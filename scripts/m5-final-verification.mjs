// Final bounded M5 continuation. v1-v5 runners/evidence are historical provenance.
import fs from 'node:fs';
import crypto from 'node:crypto';
import { parseEnv } from 'node:util';
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { resolveAndVerifyDevelopmentTargets } from './lib/development-targets.mjs';

const sha = value => crypto.createHash('sha256').update(value).digest('hex');
const historyPath = 'scripts/fixtures/m5-v6-history-preservation.json';
const registerPath = 'tasks/audits/next-stage/M5-ai-capability-platform.md';
const mode = process.argv[2];
const base = 'scripts/fixtures/';
const fixturePath = base + 'm5-final-runtime-fixture.json';
const ledgerPath = base + 'm5-v6-runtime.jsonl';
const corpus = JSON.parse(fs.readFileSync(base + 'm5-v4-development-corpus.json', 'utf8'));
const env = parseEnv(fs.readFileSync('.env', 'utf8'));
const protocolPath = base + 'm5-v6-integrated-protocol.json';
async function call(route, body, token, method = 'POST') {
  const response = await fetch('http://localhost:8000' + route, { method, headers: { 'content-type': 'application/json', ...(token ? { authorization: 'Bearer ' + token } : {}) },
    ...(body ? { body: JSON.stringify(body) } : {}), signal: AbortSignal.timeout(45_000) });
  const json = await response.json(); return { status: response.status, data: json.data, message: json.message };
}
async function login(name) {
  const result = await call('/auth/login', { email: env[name], password: env.E2E_PASSWORD });
  if (result.status !== 200 || !result.data?.accessToken) throw Error('LOGIN_FAILED_' + name);
  return { token: result.data.accessToken, userId: result.data.user.id };
}
async function database() {
  const { PrismaClient } = await import('../services/course-service/src/generated/prisma/index.js');
  const { PrismaPg } = createRequire(new URL('../services/course-service/package.json', import.meta.url))('@prisma/adapter-pg');
  const [{ connectionString }] = await resolveAndVerifyDevelopmentTargets(['course']);
  const url = new URL(connectionString); const ssl = url.searchParams.get('sslmode');
  url.searchParams.delete('sslmode'); url.searchParams.delete('channel_binding');
  return new PrismaClient({ adapter: new PrismaPg({ connectionString: url.toString(), ssl: ssl ? { rejectUnauthorized: !['require', 'prefer', 'no-verify'].includes(ssl) } : undefined }) });
}
const write = (path, value) => fs.writeFileSync(path, JSON.stringify(value, null, 2) + '\n');
const append = value => fs.appendFileSync(ledgerPath, JSON.stringify({ observedAt: new Date().toISOString(), classification: 'TECHNICAL_DEVELOPMENT_EVIDENCE', ...value }) + '\n');
const metadata = corpus.sourceSnapshots.map(s => ({ title: s.title, uri: s.uri, version: s.version, locator: s.locator, reviewedAt: new Date().toISOString(), useBasis: 'ORIGINAL_PLATFORM_CONTENT', attribution: 'NexEdu development scenario' }));
async function draft(f, token) {
  const result = await call(`/course/api/creator/goal-pack-versions/${f.versionId}`, null, token, 'GET');
  if (result.status !== 200) throw Error('DRAFT_UNAVAILABLE');
  return result.data;
}
if (mode === 'snapshot') {
  if (fs.existsSync(historyPath)) throw Error('HISTORY_SNAPSHOT_EXISTS');
  const paths = fs.readdirSync('scripts/fixtures', { recursive: true, withFileTypes: true })
    .filter(p => p.isFile() && (p.name.startsWith('m5-') || p.parentPath.includes('m5-v4-frozen-source')))
    .map(p => (p.parentPath + '/' + p.name).replaceAll('\\', '/'))
    .concat(fs.readdirSync('scripts', { withFileTypes: true }).filter(p => p.isFile() && p.name.startsWith('m5-') && p.name !== 'm5-final-verification.mjs').map(p => 'scripts/' + p.name));
  const register = fs.readFileSync(registerPath);
  fs.writeFileSync(historyPath, JSON.stringify({ observedAt: new Date().toISOString(), registerBytes: register.length,
    registerSha256: sha(register), files: Object.fromEntries(paths.map(p => [p, sha(fs.readFileSync(p))])) }, null, 2) + '\n');
  console.log(JSON.stringify({ historicalFiles: paths.length }));
} else if (mode === 'history') {
  const manifest = JSON.parse(fs.readFileSync(historyPath, 'utf8'));
  const failed = Object.entries(manifest.files).filter(([p, hash]) => !fs.existsSync(p) || sha(fs.readFileSync(p)) !== hash).map(([p]) => p);
  if (sha(fs.readFileSync(registerPath).subarray(0, manifest.registerBytes)) !== manifest.registerSha256) failed.push(registerPath);
  console.log(JSON.stringify({ checked: Object.keys(manifest.files).length, failed }));
  if (failed.length) process.exitCode = 1;
} else if (mode === 'config') {
  for (const path of ['.env', 'services/course-service/.env']) {
    const env = parseEnv(fs.readFileSync(path, 'utf8'));
    console.log(JSON.stringify({ path, gemini: env.GEMINI_API_KEY ? 'PRESENT' : 'MISSING', groq: env.GROQ_API_KEY ? 'PRESENT' : 'MISSING',
      config: Object.fromEntries(Object.entries(env).filter(([key]) => /^(DRAFT_ASSISTANCE|UNIT_EXPLANATION)/.test(key) && !/(KEY|SECRET)/.test(key))) }));
  }
} else if (mode === 'scan') {
  const serviceEnv = parseEnv(fs.readFileSync('services/course-service/.env', 'utf8'));
  const secrets = [...new Set([env.GEMINI_API_KEY, env.GROQ_API_KEY, env.E2E_PASSWORD, serviceEnv.GEMINI_API_KEY, serviceEnv.GROQ_API_KEY].filter(v => typeof v === 'string' && v.length > 5))];
  const tracked = execFileSync('git', ['-c', 'safe.directory=F:/khoaluan_final/nexedu', 'ls-files', '-co', '--exclude-standard', '-z'], { encoding: 'utf8' }).split('\0').filter(Boolean);
  const extras = ['.playwright-mcp', 'test-results'].flatMap(dir => fs.existsSync(dir) ? fs.readdirSync(dir, { recursive: true, withFileTypes: true }).filter(p => p.isFile()).map(p => p.parentPath + '/' + p.name) : []);
  const paths = [...new Set([...tracked, ...extras])].filter(p => fs.existsSync(p) && fs.statSync(p).isFile() && !/(^|[/\\])\.env(?:\.|$)/.test(p) && fs.statSync(p).size < 5_000_000);
  const matches = paths.filter(p => secrets.some(secret => fs.readFileSync(p).includes(Buffer.from(secret))));
  write(base + 'm5-v6-secret-scan.json', { observedAt: new Date().toISOString(), scannedFiles: paths.length, secretMatches: matches.length, files: matches });
  console.log(JSON.stringify({ scannedFiles: paths.length, secretMatches: matches.length }));
  if (matches.length) process.exitCode = 1;
} else if (mode === 'live-config') {
  const owner = await login('E2E_INSTRUCTOR_EMAIL');
  console.log(JSON.stringify(await call('/course/api/creator/draft-assistance/config', null, owner.token, 'GET')));
} else if (mode === 'freeze-s5') {
  const path = base + (process.argv[3] === 'v3' ? 'm5-v6-s5-v3-protocol.json' : 'm5-v6-s5-protocol.json');
  if (fs.existsSync(path)) throw Error('PROTOCOL_EXISTS');
  const files = ['unit-explanation.domain.ts', 'unit-explanation.service.ts', 'grounded-entailment-v4.ts', 'text-provider-v4.ts', 'source-policy.ts'].map(p => 'services/course-service/src/draft-assistance/' + p);
  write(path, { observedAt: new Date().toISOString(), classification: 'TECHNICAL_DEVELOPMENT_EVIDENCE', tasks: ['EXPLAIN', 'SUMMARY', 'QA_MEANING'], additionalUiGenerations: 1,
    maxApiGenerations: 3, maxApiProviderPosts: 15, retry: 'Only adapter bounded transient retry; no quality rerun in this lineage',
    oracle: 'Retain v4 task/fact oracle, use current publicly readable manually authored development Unit; main factual/task review required',
    productionQualified: false, files: Object.fromEntries(files.map(p => [p, sha(fs.readFileSync(p))])), corpusSha256: sha(fs.readFileSync(base + 'm5-v4-development-corpus.json')) });
  console.log(JSON.stringify({ frozen: path, files: files.length }));
} else if (mode === 'freeze') {
  if (fs.existsSync(protocolPath)) throw Error('INTEGRATED_PROTOCOL_EXISTS');
  const names = ['source-quote-spans.ts', 'rejected-output-diagnostics.ts', 's2-operations.ts', 'draft-assistance.schema.ts', 'draft-assistance.controller.ts', 'draft-assistance.service.ts', 'source-policy.ts', 'unit-explanation.controller.ts', 'unit-explanation.domain.ts', 'unit-explanation.service.ts', 'grounded-entailment-v4.ts', 'text-provider.ts', 'text-provider-v4.ts'];
  const paths = names.map(p => 'services/course-service/src/draft-assistance/' + p).concat(['apps/web-client/src/app/actions/admin/reviewed-field-baseline.ts', 'apps/web-client/src/components/admin/admin-reviewed-field-baseline-review.tsx', 'apps/web-client/src/app/(admin)/admin/learning-foundation/page.tsx', 'apps/web-client/src/app/actions/instructor/goal-packs.ts', 'apps/web-client/src/app/actions/learning.ts', 'apps/web-client/src/components/instructor/draft-assistance-panel.tsx', 'apps/web-client/src/components/learning/unit-assistance-panel.tsx', 'scripts/m5-final-verification.mjs']);
  write(protocolPath, { observedAt: new Date().toISOString(), classification: 'TECHNICAL_DEVELOPMENT_EVIDENCE', selectedScope: ['rewrite','summary','EXPLAIN','QA_MEANING'], maxS2ApiGenerations: 2, maxS5ApiGenerations: 2, maxUiGenerations: 2,
    maxProviderPosts: 45, stop: 'One API attempt per task and one UI attempt per lane; no quality reruns after integrated protocol',
    oracle: 'v4 factual/task requirements retained for comparison; fresh approved publicly readable development Unit, no human usefulness/review-time claim',
    productionQualified: false, predecessor: 'M5 §19 and v5 integrated protocol; unchanged failures',
    files: Object.fromEntries(paths.map(p => [p, sha(fs.readFileSync(p))])), corpusSha256: sha(fs.readFileSync(base + 'm5-v4-development-corpus.json')) });
  console.log(JSON.stringify({ frozen: protocolPath, files: paths.length }));
  append({ event: 'INTEGRATED_PROTOCOL_FROZEN', protocolPath, protocolSha256: sha(fs.readFileSync(protocolPath)) });
} else if (mode === 'enable' || mode === 'disable') {
  const path = 'services/course-service/.env'; let content = fs.readFileSync(path, 'utf8');
  for (const key of ['DRAFT_ASSISTANCE_ENABLED', 'DRAFT_ASSISTANCE_FALLBACK_ENABLED', 'UNIT_EXPLANATION_ENABLED', 'UNIT_EXPLANATION_DEV_FIXTURE_ENABLED']) {
    const value = mode === 'enable' ? 'true' : 'false';
    content = content.replace(new RegExp('^' + key + '=.*$', 'm'), key + '=' + value);
  }
  fs.writeFileSync(path, content); console.log(JSON.stringify({ mode, serviceRestartRequired: true }));
} else if (mode === 'public-inventory') {
  const db = await database();
  try {
    const units = await db.learningUnit.findMany({ where: { courseId: null, packVersion: { status: 'PUBLISHED' } }, select: { id: true, title: true, summary: true, sourceReferences: true, packVersion: { select: { id: true, pack: { select: { key: true } } } } }, take: 25 });
    console.log(JSON.stringify(units.map(u => ({ id: u.id, title: u.title, summary: u.summary, packKey: u.packVersion.pack.key, sources: u.sourceReferences })), null, 2));
  } finally { await db.$disconnect(); }
} else if (mode === 'diagnose-s5') {
  const f = JSON.parse(fs.readFileSync(fixturePath, 'utf8')); const db = await database();
  try {
    const { resolveApprovedSources } = await import('../services/course-service/src/draft-assistance/source-policy.ts');
    const { buildUnitAssistancePrompt, buildUnitQuoteSpans, resolveUnitAnswerQuoteSpans, UNIT_ASSISTANCE_QUESTIONS, UNIT_ASSISTANCE_PROVIDER_SCHEMA, UNIT_ASSISTANCE_GROUNDING_VERSION, validateUnitAnswer } = await import('../services/course-service/src/draft-assistance/unit-explanation.domain.ts');
    const { DraftTextProviderAdapterV4 } = await import('../services/course-service/src/draft-assistance/text-provider-v4.ts');
    const unit = await db.learningUnit.findUniqueOrThrow({ where: { id: f.learnerUnitId } });
    const bundle = unit.sourceReferences.map(s => ({ title: s.title, uri: s.uri, version: s.version, locator: s.locator, excerpt: s.aiProcessing.excerpt }));
    const approved = resolveApprovedSources(unit.sourceReferences, bundle, { ownerId: f.ownerUserId, developmentOnly: false });
    if (approved.dataClass !== 'PUBLIC_REVIEWED_RIGHTS_VERIFIED' || !approved.providers.includes('groq')) throw Error('PUBLIC_DIAGNOSTIC_NOT_ALLOWED');
    const intent = process.argv[3] || 'EXPLAIN';
    const quoteSpans = buildUnitQuoteSpans(approved);
    const path = base + 'm5-v6-s5-diagnostic-' + UNIT_ASSISTANCE_GROUNDING_VERSION + '-' + intent + '.json';
    const claim = fs.openSync(path, 'wx'); fs.closeSync(claim);
    const result = await new DraftTextProviderAdapterV4().generate({ dataClassification: approved.dataClass, prompt: buildUnitAssistancePrompt({ intent, question: UNIT_ASSISTANCE_QUESTIONS[intent], approved, quoteSpans }), schema: UNIT_ASSISTANCE_PROVIDER_SCHEMA, responseMode: 'JSON_OBJECT', retry503: false,
      candidates: [{ provider: 'groq', model: 'openai/gpt-oss-120b', apiKey: env.GROQ_API_KEY }], maxOutputTokens: 900, timeoutMs: 9000 });
    let validation;
    try { validation = { claims: validateUnitAnswer(resolveUnitAnswerQuoteSpans(result.text, approved, quoteSpans), approved), status: 'LOCAL_VALID' }; }
    catch (error) { validation = { status: 'REJECTED', diagnostic: error.diagnostic, code: error.code }; }
    write(path, { observedAt: new Date().toISOString(), classification: 'DEVELOPMENT_DIAGNOSTIC_ONLY_NOT_ACCEPTANCE', intent, rawPublicDevelopmentOutput: JSON.parse(result.text), validation, attempts: result.attempts, contextSha256: sha(JSON.stringify(approved.sources)) });
    console.log(JSON.stringify({ evidence: path, validation }));
  } finally { await db.$disconnect(); }
} else if (mode === 'prepare') {
  if (fs.existsSync(fixturePath)) throw Error('CURRENT_FIXTURE_EXISTS');
  const db = await database();
  try {
    const owner = await login('E2E_INSTRUCTOR_EMAIL'); const admin = await login('E2E_ADMIN_EMAIL');
    const publicScenario = process.argv.includes('--public');
    const key = publicScenario ? 'M5_FINAL_PUBLIC_DEVELOPMENT' : 'M5_AI_ACCEPTANCE';
    if (await db.goalLearningPack.findUnique({ where: { key } })) throw Error('PACK_ALREADY_EXISTS');
    const fields = { ...corpus.manualBaseline.fields, summary: corpus.positiveTasks.find(t => t.request.operation === 'rewrite').request.selectedFieldText };
    const created = await call('/course/api/creator/goal-packs', { key, title: 'M5 current development scenario', description: 'Technical evidence only', goalId: 'FOUNDATION', targetClaims: [], requirements: [], prerequisites: [], sourceReferences: metadata,
      units: [{ key: 'HTTP_CURRENT', title: 'HTTP request and response', order: 0, conceptKey: 'm5-http-current', ...fields, sourceReferences: metadata, freshnessAt: new Date().toISOString(), estimatedMinutes: 5, prerequisiteKeys: [], assessmentBlueprint: { claims: [], rubric: [] }, practiceItems: [] }] }, owner.token);
    if (created.status !== 201) throw Error('CREATE_FAILED');
    const f = { key, versionId: created.data.id, ownerUserId: owner.userId, dataClass: publicScenario ? 'PUBLIC_REVIEWED_RIGHTS_VERIFIED' : 'SYNTHETIC' };
    const initial = await draft(f, owner.token); f.unitId = initial.units[0].id;
    write(fixturePath, f);
    for (const source of corpus.sourceSnapshots) {
      const current = await draft(f, owner.token);
      const review = await call(`/course/api/admin/goal-pack-versions/${f.versionId}/units/${f.unitId}/ai-source-review`, { expectedUpdatedAt: current.updatedAt, referenceId: source.sourceId, excerpt: source.excerpt, dataClass: f.dataClass, rightsConfirmed: true, externalProcessingAllowed: true, providers: ['gemini', 'groq'] }, admin.token);
      if (review.status !== 200) throw Error('SOURCE_REVIEW_FAILED');
      const grant = await call(`/course/api/creator/goal-pack-versions/${f.versionId}/units/${f.unitId}/ai-source-grant`, { expectedUpdatedAt: review.data.updatedAt, referenceId: source.sourceId, expectedExcerptHash: source.excerptSha256, allow: true }, owner.token);
      if (grant.status !== 200) throw Error('OWNER_GRANT_FAILED');
    }
    const unit = await db.learningUnit.findUniqueOrThrow({ where: { id: f.unitId } });
    const version = await db.goalLearningPackVersion.findUniqueOrThrow({ where: { id: f.versionId } });
    const published = await db.goalLearningPackVersion.create({ data: { packId: version.packId, version: 2, goalId: 'FOUNDATION', title: 'M5 manually authored development Unit', status: 'PUBLISHED', ownerId: owner.userId, publishedAt: new Date(), sourceReferences: metadata } });
    const learner = await db.learningUnit.create({ data: { packVersionId: published.id, key: 'HTTP_CURRENT_PUBLIC', title: unit.title, order: 0, conceptKey: unit.conceptKey, ...fields, sourceReferences: unit.sourceReferences, estimatedMinutes: 5, assessmentBlueprint: {}, practiceItems: [] } });
    f.learnerVersionId = published.id; f.learnerUnitId = learner.id; write(fixturePath, f);
    if (publicScenario) {
      const publicUnit = await call(`/course/api/public/learning-units/${learner.id}`, null, null, 'GET');
      if (publicUnit.status !== 200 || publicUnit.data.id !== learner.id || publicUnit.data.packVersionId !== published.id) throw Error('PUBLIC_UNIT_NOT_READABLE');
    }
    append({ event: 'PREPARED', fixture: f, publicLifecycle: 'Manually authored development published snapshot; no generated output published', corpusSha256: sha(fs.readFileSync(base + 'm5-v4-development-corpus.json')) });
    console.log(JSON.stringify({ mode, fixture: f, providerCalls: 0 }));
  } finally { await db.$disconnect(); }
} else if (mode === 's2-boundaries') {
  const f = JSON.parse(fs.readFileSync(fixturePath, 'utf8')); const db = await database();
  try {
    const owner = await login('E2E_INSTRUCTOR_EMAIL'); const learner = await login('E2E_STUDENT_FREE_EMAIL'); const admin = await login('E2E_ADMIN_EMAIL');
    const current = await draft(f, owner.token); const source = corpus.sourceSnapshots[0];
    const sourceBundle = [{ title: source.title, uri: source.uri, version: source.version, locator: source.locator, excerpt: source.excerpt }];
    const route = `/course/api/creator/goal-pack-versions/${f.versionId}/units/${f.unitId}/draft-assistance`;
    const input = { operation: 'rewrite', selectedField: 'summary', editIntent: 'CLARIFY', claim: 'Clarify source-supported request and response roles.', learnerLevel: 'BEGINNER', unitOutline: 'HTTP messages', expectedUpdatedAt: current.updatedAt, sourceBundle };
    const before = await db.draftAssistanceProposal.count({ where: { packVersionId: f.versionId } });
    const noConsent = await call(route, { ...input, requestId: crypto.randomUUID() }, owner.token);
    const wrongRole = await call(route, { ...input, allowSelectedFieldProcessing: true, requestId: crypto.randomUUID() }, learner.token);
    const badHash = await call(`/course/api/admin/goal-pack-versions/${f.versionId}/units/${f.unitId}/ai-source-review`, { expectedUpdatedAt: current.updatedAt, referenceId: source.sourceId, excerpt: source.excerpt, dataClass: f.dataClass, rightsConfirmed: true, externalProcessingAllowed: true, providers: ['gemini', 'groq'], reviewedFields: [{ field: 'summary', valueHash: '0'.repeat(64) }] }, admin.token);
    const after = await db.draftAssistanceProposal.count({ where: { packVersionId: f.versionId } });
    const pass = noConsent.status === 400 && wrongRole.status === 403 && badHash.status === 409 && before === after;
    append({ event: 'S2_PUBLIC_AUTHORIZATION_BOUNDARIES', noConsent: noConsent.status, wrongRole: wrongRole.status, reviewedFieldHashMismatch: badHash.status, createdProposals: after - before, providerCalls: 0, pass });
    console.log(JSON.stringify({ mode, pass })); if (!pass) process.exitCode = 1;
  } finally { await db.$disconnect(); }
} else if (mode === 'review-field') {
  const f = JSON.parse(fs.readFileSync(fixturePath, 'utf8')); const owner = await login('E2E_INSTRUCTOR_EMAIL'); const admin = await login('E2E_ADMIN_EMAIL');
  for (const source of corpus.sourceSnapshots) {
    const current = await draft(f, owner.token); const unit = current.units.find(u => u.id === f.unitId);
    const review = await call(`/course/api/admin/goal-pack-versions/${f.versionId}/units/${f.unitId}/ai-source-review`, { expectedUpdatedAt: current.updatedAt, referenceId: source.sourceId, excerpt: source.excerpt, dataClass: f.dataClass, rightsConfirmed: true, externalProcessingAllowed: true, providers: ['gemini', 'groq'],
      reviewedFields: [{ field: 'summary', valueHash: sha(JSON.stringify(['summary', unit.summary])) }] }, admin.token);
    if (review.status !== 200) throw Error('FIELD_REVIEW_FAILED');
    const grant = await call(`/course/api/creator/goal-pack-versions/${f.versionId}/units/${f.unitId}/ai-source-grant`, { expectedUpdatedAt: review.data.updatedAt, referenceId: source.sourceId, expectedExcerptHash: source.excerptSha256, allow: true }, owner.token);
    if (grant.status !== 200) throw Error('FIELD_GRANT_FAILED');
    append({ event: 'FIELD_REVIEWED_AND_OWNER_GRANTED', referenceId: source.sourceId, field: 'summary', httpStatus: [review.status, grant.status] });
  }
  console.log(JSON.stringify({ mode, reviewed: 'summary', providerCalls: 0 }));
} else if (mode === 'measure' || mode === 'observe') {
  const lockPath = base + 'm5-final-runtime.lock';
  const claim = fs.openSync(lockPath, 'wx'); fs.closeSync(claim);
  const f = JSON.parse(fs.readFileSync(fixturePath, 'utf8')); let db;
  try {
    db = await database();
    const owner = await login('E2E_INSTRUCTOR_EMAIL'); const learner = await login('E2E_STUDENT_FREE_EMAIL');
    const selected = process.argv[3];
    if (!['rewrite', 'summary', 'EXPLAIN', 'QA_MEANING'].includes(selected)) throw Error('SELECT_ONE_BOUNDED_TASK');
    const pacingRows = fs.existsSync(ledgerPath) ? fs.readFileSync(ledgerPath, 'utf8').split(/\r?\n/).filter(Boolean).map(JSON.parse) : [];
    const lastResult = pacingRows.filter(r => r.event === 'TASK_RESULT').at(-1);
    const waitMs = lastResult ? Math.max(0, 65_000 - (Date.now() - Date.parse(lastResult.observedAt))) : 0;
    if (waitMs) { console.log(JSON.stringify({ pacingWaitMs: waitMs })); await new Promise(resolve => setTimeout(resolve, Math.min(waitMs, 60_000))); if (waitMs > 60_000) await new Promise(resolve => setTimeout(resolve, waitMs - 60_000)); }
    const tasks = corpus.positiveTasks.filter(t => !selected || t.request.operation === selected || t.request.body?.intent === selected);
    for (const task of tasks) {
      const integrated = mode === 'measure' && fs.existsSync(protocolPath);
      if (mode === 'measure' && !integrated) throw Error('FINAL_PROTOCOL_REQUIRED');
      const protocolSha256 = integrated ? sha(fs.readFileSync(protocolPath)) : null;
      const priorRows = fs.existsSync(ledgerPath) ? fs.readFileSync(ledgerPath, 'utf8').split(/\r?\n/).filter(Boolean).map(JSON.parse) : [];
      if (priorRows.some(r => r.event === 'TASK_START' && r.taskId === task.id && r.phase === mode)) throw Error('TASK_ALREADY_ATTEMPTED');
      if (integrated) {
        const s5v3 = task.lane === 'S5' && fs.existsSync(base + 'm5-v6-s5-v3-protocol.json');
        const protocol = JSON.parse(fs.readFileSync(integrated ? protocolPath : base + (s5v3 ? 'm5-v6-s5-v3-protocol.json' : 'm5-v6-s5-protocol.json'), 'utf8'));
        if (sha(fs.readFileSync(base + 'm5-v4-development-corpus.json')) !== protocol.corpusSha256) throw Error('CURRENT_CORPUS_CHANGED');
        for (const [path, hash] of Object.entries(protocol.files)) if (sha(fs.readFileSync(path)) !== hash) throw Error('CURRENT_S5_SOURCE_CHANGED');
        const rows = fs.existsSync(ledgerPath) ? fs.readFileSync(ledgerPath, 'utf8').split(/\r?\n/).filter(Boolean).map(JSON.parse) : [];
        if (integrated && !rows.some(r => r.event === 'INTEGRATED_PROTOCOL_FROZEN' && r.protocolSha256 === protocolSha256)) throw Error('INTEGRATED_PROTOCOL_CHANGED');
        if (rows.some(r => r.event === 'TASK_START' && r.taskId === task.id && Boolean(r.integrated) === integrated && Boolean(r.s5v3) === s5v3)) throw Error('TASK_ALREADY_ATTEMPTED');
      }
      const requestId = crypto.randomUUID(); const started = Date.now();
      append({ event: 'TASK_START', taskId: task.id, requestId, phase: mode, integrated, protocolSha256, sourceSha256: Object.fromEntries(['s2-operations.ts','draft-assistance.service.ts','unit-explanation.domain.ts','unit-explanation.service.ts','rejected-output-diagnostics.ts'].map(p=>['services/course-service/src/draft-assistance/'+p,sha(fs.readFileSync('services/course-service/src/draft-assistance/'+p))])) });
      append({ event: 'EFFECTIVE_DEVELOPMENT_BUILD', taskId: task.id, requestId, files: Object.fromEntries(['s2-operations.js','draft-assistance.service.js','unit-explanation.domain.js','unit-explanation.service.js','rejected-output-diagnostics.js'].map(p=>['services/course-service/dist/draft-assistance/'+p,sha(fs.readFileSync('services/course-service/dist/draft-assistance/'+p))])), config: Object.fromEntries(Object.entries(parseEnv(fs.readFileSync('services/course-service/.env','utf8'))).filter(([k])=>/^(DRAFT_ASSISTANCE|UNIT_EXPLANATION|M5_REJECTED)/.test(k)&&!/(KEY|SECRET)/.test(k))) });
      let result, attempts, failureCode;
      if (task.lane === 'S2') {
        const current = await draft(f, owner.token); const { sourceIds, selectedFieldText, ...request } = task.request;
        const sourceBundle = corpus.sourceSnapshots.filter(s => sourceIds.includes(s.sourceId)).map(({ title, uri, version, locator, excerpt }) => ({ title, uri, version, locator, excerpt }));
        result = await call(`/course/api/creator/goal-pack-versions/${f.versionId}/units/${f.unitId}/draft-assistance`, { ...request, requestId, expectedUpdatedAt: current.updatedAt, sourceBundle, ...(request.operation === 'rewrite' ? { allowSelectedFieldProcessing: true } : {}) }, owner.token);
        const row = await db.draftAssistanceProposal.findUnique({ where: { requestId: sha(JSON.stringify([owner.userId, requestId])) } });
        attempts = row?.usage?.attempts || []; failureCode = row?.usage?.failureCode;
      } else {
        result = await call(`/course/api/learning-units/${f.learnerUnitId}/assistance`, task.request.body, learner.token);
        attempts = result.data?.attempts || []; failureCode = result.data?.reason;
      }
      append({ event: 'TASK_RESULT', taskId: task.id, requestId, phase: mode, protocolSha256, httpStatus: result.status, latencyMs: Date.now() - started, attempts, failureCode: failureCode || null, response: result.data, message: result.message, mainReview: 'PENDING', oracle: task.oracle });
      console.log(JSON.stringify({ taskId: task.id, httpStatus: result.status, status: result.data?.status, failureCode, attempts: attempts.length }));
    }
  } finally { await db?.$disconnect(); fs.unlinkSync(lockPath); }
} else if (mode === 'cleanup') {
  const f = JSON.parse(fs.readFileSync(fixturePath, 'utf8')); const db = await database();
  try {
    const pack = await db.goalLearningPack.findUnique({ where: { key: f.key } });
    if (pack && pack.ownerId !== f.ownerUserId) throw Error('OWNER_MISMATCH');
    if (pack) await db.goalLearningPack.delete({ where: { id: pack.id } });
    append({ event: 'CLEANUP', key: f.key, deleted: Boolean(pack) }); fs.unlinkSync(fixturePath);
    console.log(JSON.stringify({ mode, deleted: Boolean(pack) }));
  } finally { await db.$disconnect(); }
} else throw Error('CHOOSE_snapshot_history_config_live-config_enable_disable_prepare_measure_cleanup');
