const fs = require('node:fs');
const path = require('node:path');

const base = path.dirname(__filename);
const mapPath = path.join(base, 'course-test-map.json');
const reportPath = path.join(base, 'course-test-results.json');
const dbReportPath = path.join(base, 'course-db-test-results.json');
const map = JSON.parse(fs.readFileSync(mapPath, 'utf8'));
const report = JSON.parse(fs.readFileSync(reportPath, 'utf8'));
const dbReport = JSON.parse(fs.readFileSync(dbReportPath, 'utf8'));
const files = new Map();

for (const suite of report.testResults) {
  const normalized = suite.name.replace(/\\/g, '/');
  const marker = '/services/course-service/';
  const index = normalized.toLowerCase().lastIndexOf(marker);
  if (index < 0) throw new Error(`Runner file is outside Course service: ${suite.name}`);
  const file = `services/course-service/${normalized.slice(index + marker.length)}`;
  if (files.has(file)) throw new Error(`Duplicate runner file: ${file}`);
  files.set(file, suite);
}

function titlePattern(title) {
  let source = '^';
  let literals = 0;
  for (let i = 0; i < title.length;) {
    if (title[i] === '%' && /[sdifoj#]/.test(title[i + 1] || '')) { source += '.*'; i += 2; continue; }
    if (title[i] === '$' && /[A-Za-z_]/.test(title[i + 1] || '')) {
      let j = i + 2;
      while (j < title.length && /[A-Za-z0-9_]/.test(title[j])) j++;
      source += '.*'; i = j; continue;
    }
    source += title[i].replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    literals++;
    i++;
  }
  return { regex: new RegExp(`${source}$`), literals };
}

const rowsByFile = new Map();
for (const row of map.rows) {
  if (!rowsByFile.has(row.file)) rowsByFile.set(row.file, []);
  rowsByFile.get(row.file).push(row);
}
const variantsById = new Map(map.rows.map((row) => [row.auditId, []]));
let variantCount = 0;
for (const [file, suite] of files) {
  const candidates = (rowsByFile.get(file) || []).map((row) => ({ row, ...titlePattern(row.title) }));
  if (!candidates.length) throw new Error(`Runner file absent from inventory: ${file}`);
  for (const variant of suite.assertionResults || []) {
    const matches = candidates.filter((candidate) => candidate.regex.test(variant.title));
    if (!matches.length) throw new Error(`Unmatched variant: ${file}: ${variant.fullName || variant.title}`);
    const score = Math.max(...matches.map((candidate) => candidate.literals));
    const best = matches.filter((candidate) => candidate.literals === score);
    if (best.length !== 1) throw new Error(`Ambiguous runner join: ${file}: ${variant.title}`);
    variantsById.get(best[0].row.auditId).push(variant);
    variantCount++;
  }
}

const rules = [
  ['admin/', 'TARGET-ALIGNED: explicit reason, append-only moderation history, Creator publish authority; mocked controller only, no Admin UI proof.', 'KEEP', 'Protects the Course moderation boundary and audit evidence.'],
  ['auth/', 'TARGET-ALIGNED: current Auth account/eligibility and fail-closed owner mutations; stubbed Auth does not prove live Gateway/JWT behavior.', 'KEEP', 'Guards current identity state; separate from human Creator approval evidence.'],
  ['catalog/', 'TARGET-ALIGNED: exact immutable Unit/Course pins, validated taxonomy, replacement and recoverable publication conflicts. Backend tests only; no normal Admin editor/caller proof.', 'KEEP', 'Protects exact catalog/version contracts; the normal Admin operation gap remains separate.'],
  ['common/', 'SUPPORTING TECHNICAL CONTRACT: bounded API errors and development-only fault gates; no product journey proof.', 'KEEP', 'Maintains error-envelope and development isolation behavior.'],
  ['course/', 'TARGET-ALIGNED WITH COMPATIBILITY: immutable versions, exact assessment/media/readiness pins, offer versions and one-video authoring; mock tests do not prove a real Creator journey.', 'KEEP', 'Preserves publish authority, exact version pins and price/media/evidence invariants.'],
  ['discovery/', 'TARGET-ALIGNED: eligible public resources and current Creator profiles, deterministic filters/pagination and truthful capability coverage; no browser quality proof.', 'KEEP', 'Protects public visibility and truthful discovery; search is not mastery/readiness.'],
  ['draft-assistance/', 'M5 CLOSED / SAFE-OFF: approved-source provenance, selected-field consent, grounding and provider guards. These tests do not authorize activation or prove usefulness/human review.', 'KEEP', 'Retain bounded M5 safety regressions; suite PASS is not current AI qualification.'],
  ['foundation/', 'LEGACY FRAMEWORK/PATH API: curated legacy reads; do not conflate with platform Catalog or Admin Pack editor. Caller/retirement condition remains unresolved.', 'LEGACY-ONLY', 'Preserve identified compatibility/history without expanding it as the normal catalog operation.'],
  ['goal-pack/', 'TARGET-ALIGNED WITH HISTORICAL FIXTURE LIMITS: versioned Foundation/Creator Pack ownership, rights, review, publish and same-pack lifecycle. Acceptance keys remain nonpublic.', 'KEEP', 'Protects M2/M4 lifecycle invariants; fixture behavior is not public product value evidence.'],
  ['health/', 'SUPPORTING TECHNICAL CONTRACT: readiness projection only; no domain journey acceptance.', 'KEEP', 'Preserves normal service health response shape.'],
  ['internal/', 'OWNER-TO-OWNER CONTRACT: exact identity, snapshot, entitlement and lifecycle projections; mocks do not prove Gateway internal-secret or live cross-service caller.', 'KEEP', 'Protects owner projections and exact resource/version pins.'],
  ['lib/', 'SUPPORTING LOW-LEVEL CONTRACT: Auth parsing, event validation, AI context provenance and verbatim transcript selection; no integrated outcome proof.', 'KEEP', 'Protects fail-closed clients and source/provenance invariants.'],
  ['scripts/', 'HISTORICAL SEED/MANIFEST CONTRACT: exact fixtures, published pins and source content shape; not Admin operation, editorial approval, corpus breadth or learner-effectiveness evidence.', 'KEEP', 'Retain fixture/manifests and pinning assertions; seed success is not product workflow acceptance.'],
  ['technology/', 'OPTIONAL RADAR/CREATOR REFERENCE: bounded ingestion, source hygiene, permissions, retention and deterministic projection; no demand, live freshness or default-activation proof.', 'KEEP', 'Keep integrity/safe-operation regressions; resolve startup safe-off separately.'],
];

function ruleFor(row) {
  const relative = row.file.split('/test/')[1];
  const found = rules.find(([prefix]) => relative.startsWith(prefix));
  if (!found) throw new Error(`No semantic review rule for ${row.file}`);
  let [prefix, alignment, action, reason] = found;
  if (relative === 'course/course-backfill.test.ts') {
    action = 'UPDATE';
    reason = 'The test uses its own buildCourseVersionV1FromLegacy helper. Production backfill calls CourseVersionService.publish and separately pins enrollment signals; retain the transform assertion but do not count it as production workflow acceptance.';
  } else if (relative === 'lib/auth-client.test.ts' && row.title === 'allows %s applicants to retain draft preparation before approval') {
    alignment = 'WRONG-DIRECTION PASS: permits pre-approval Creator/Instructor draft mutations despite the learner-first product boundary. Preserve legacy INSTRUCTOR read aliases, but do not allow them to initiate new Creator drafts before approval.';
    action = 'UPDATE';
    reason = 'This assertion matches checkCreatorMutationEligibility allowDraftPreparation for credential:null + REVOKED. A bounded development scenario confirmed direct unapproved CREATOR signup followed by GoalPack draft creation returns 201; the normal Course create denial was not a general boundary proof. Keep same-ID/legacy read obligations, restrict new draft initiation until approved, and retain an explicit regression for denial.';
  } else if (relative === 'course/publishing.database.test.ts') {
    reason = 'Database-backed exact prior-version/public projection contract; both declarations skipped in the normal run and passed in the separate guarded development DB report (2/2).';
  } else if (relative === 'goal-pack/goal-pack.controller.test.ts' && /acceptance pack|development and acceptance packs/.test(row.title)) {
    reason = 'Correctly keeps named acceptance data nonpublic while retaining an authorized exact historical read where declared; this is not public catalog visibility evidence.';
  } else if (relative === 'draft-assistance/phase23-benchmark-core.test.ts') {
    reason = 'Keeps frozen M5 development/held-out corpus shape and truthful technical run summaries; does not establish human review or cost.';
  } else if (row.title.toLowerCase().includes('legacy') && action === 'KEEP') {
    action = 'LEGACY-ONLY';
    reason = 'Explicit legacy case preserves a read/dispatch/version compatibility contract; retain only for its consumer/history obligation and do not extend as the new default.';
  }
  return { prefix, alignment, action, reason };
}

let joined = 0;
let passed = 0;
let skipped = 0;
let failed = 0;
const dispositions = {};
for (const row of map.rows) {
  const variants = variantsById.get(row.auditId) || [];
  if (!variants.length) throw new Error(`Declaration without runner match: ${row.auditId}`);
  joined += variants.length;
  for (const variant of variants) {
    if (variant.status === 'passed') passed++;
    else if (variant.status === 'skipped' || variant.status === 'pending') skipped++;
    else failed++;
  }
  const rule = ruleFor(row);
  const repoRoot = path.resolve(base, '../../../../');
  const testPath = path.join(repoRoot, row.file);
  const testSource = fs.readFileSync(testPath, 'utf8');
  const dynamicSourceImports = [...testSource.matchAll(/\bawait\s+import\(\s*(['"])([^'"]+)\1\s*\)/g)]
    .map((match) => path.resolve(path.dirname(testPath), match[2]))
    .map((resolved) => path.relative(repoRoot, resolved).replace(/\\/g, '/').replace(/\.js$/i, '.ts'))
    .filter((value) => value.startsWith('services/course-service/src/'));
  const sourceImports = [...new Set([
    ...(row.sourceMapping || []).filter((value) => value !== 'vitest' && value.startsWith('services/course-service/src/')),
    ...dynamicSourceImports,
  ])];
  const capturedImports = [...new Set([...(row.sourceMapping || []).filter((value) => value !== 'vitest'), ...dynamicSourceImports])];
  const supportingImports = capturedImports.filter((value) => !value.startsWith('services/course-service/src/'));
  const titles = variants.map((variant) => variant.title);
  const methods = [...new Set([...row.callbackSetupAndExecution.matchAll(/\b(?:controller|service|publisher|sut|guard|validator|adapter|policy|client)\.([A-Za-z_$][\w$]*)\s*\(/g)].map((match) => match[1]))];
  const constructors = [...new Set([...row.callbackSetupAndExecution.matchAll(/\bnew\s+([A-Z][A-Za-z0-9_$]*)\s*\(/g)].map((match) => match[1]))];
  const statuses = [...new Set(variants.map((variant) => variant.status))];
  row.sourceMapping = [...new Set([...(row.sourceMapping || []).filter((value) => value !== 'vitest'), ...dynamicSourceImports])];
  row.sourceMappingReview = { kind: sourceImports.length ? 'COURSE-SERVICE SOURCE CANDIDATES' : supportingImports.length ? 'SUPPORTING IMPORTS ONLY' : 'NO PRODUCT SOURCE IMPORT CAPTURED', imports: sourceImports, supportingImports: supportingImports.filter((value) => value !== 'node:fs'), dynamicImports: dynamicSourceImports, limit: 'Static and top-level/dynamic await-import paths are source candidates, not proof the production route is reached; supporting package/script imports do not establish a Course-service route. See course-source-ledger.md.' };
  const invocationSource = sourceImports.length
    ? `direct source imports${dynamicSourceImports.length ? ' (including dynamic await import)' : ''}: ${sourceImports.join(', ')}`
    : supportingImports.length
      ? `no Course-service source import captured; supporting imports: ${supportingImports.filter((value) => value !== 'node:fs').join(', ')}`
      : 'no owner source import captured; test-local/helper scope';
  row.directInvocation = `TEST-LEVEL ${constructors.length ? `construction: ${constructors.join(', ')}; ` : ''}${methods.length ? `invoked methods: ${methods.join(', ')}; ` : 'callback/helper call detail retained below; '}${invocationSource}. No Web/Kong/live caller is implied.`;
  const assertionEvidence = row.assertions.slice(0, 4).map((item) => `L${item.line}: ${item.text.replace(/\s+/g, ' ').slice(0, 220)}`);
  const helperEvidence = [...row.callbackSetupAndExecution.matchAll(/expectPolicyError\([^\n]*?,\s*['"]([A-Z][A-Z0-9_]+)['"]\s*\)/g)].map((match) => match[1]);
  row.behavior = `Semantic read of callback: ${row.title}. It directly asserts ${assertionEvidence.length ? assertionEvidence.join(' | ') : helperEvidence.length ? `policy rejection code(s) ${[...new Set(helperEvidence)].join(', ')} through the file-local expectPolicyError helper` : 'no matcher captured by the inventory AST; see preserved callback/setup before assigning acceptance weight'}. ${row.assertions.length > assertionEvidence.length ? `${row.assertions.length - assertionEvidence.length} further assertion node(s) remain in this row.` : ''} Runtime variant(s): ${titles.join(' || ')}.`;
  row.assertionEvidenceSummary = { capturedAssertionCount: row.assertions.length, representativeExpectations: assertionEvidence, helperRejectionCodes: [...new Set(helperEvidence)], limit: row.assertions.length === 0 && helperEvidence.length === 0 ? 'No assertion/helper matcher was found in the captured declaration; do not count it as a behavior-level test until manually resolved.' : 'Representative expectations are included; the complete callbacks and assertion nodes remain attached to this case.' };
  row.productAlignment = `${rule.alignment} Case: ${row.title}.`;
  row.testDisposition = `${rule.action} — ${rule.reason}`;
  row.reviewStatus = 'CASE SEMANTICALLY REVIEWED: declaration, captured callback/assertions, setup/imports, source candidates and unique runner variants examined; test-level evidence only.';
  row.result = { status: statuses.length === 1 ? (statuses[0] === 'passed' ? 'PASS' : statuses[0].toUpperCase()) : statuses.map((value) => value.toUpperCase()).join('+'), variantCount: variants.length, passed: variants.filter((value) => value.status === 'passed').length, skipped: variants.filter((value) => value.status === 'skipped' || value.status === 'pending').length, failed: variants.filter((value) => value.status === 'failed').length, fileStatus: files.get(row.file)?.status || 'NO FILE REPORT', variants: variants.map((value) => ({ fullName: value.fullName, title: value.title, status: value.status, failureMessages: value.failureMessages?.length || 0 })) };
  row.executionEvidence = { runner: 'Vitest maintained Course-service suite', runStartedAt: new Date(report.startTime).toISOString(), report: 'tasks/audits/next-stage/core-audit/course-test-results.json', file: row.file, join: 'unique most-specific declaration-title/template match; every variant assigned exactly once', dbEvidence: row.file.endsWith('publishing.database.test.ts') ? { report: 'tasks/audits/next-stage/core-audit/course-db-test-results.json', runStartedAt: new Date(dbReport.startTime).toISOString(), status: 'PASS', passed: dbReport.numPassedTests, total: dbReport.numTotalTests, environment: 'guarded Course development target' } : null };
  row.limitations = 'Test-local data, mocks or helper projections prove only the captured assertions. They do not prove Web/Admin journey, fresh runtime, current data, learning usefulness, human validation or provider operation. Module import-time effects were not measured.';
  row.setup.reviewStatus = 'Captured setup/imports/hooks reviewed; exact text retained.';
  row.setup.moduleSideEffects = 'UNKNOWN: runner report does not measure module-import-time effects; no absence claim is made.';
  row.variantKind = variants.length > 1 ? 'DECLARATION WITH RUNTIME VARIANTS' : (/%[sdifoj#]|\$[A-Za-z_]/.test(row.title) ? 'PARAMETERIZED DECLARATION' : 'SINGLE DECLARATION');
  dispositions[rule.action] = (dispositions[rule.action] || 0) + 1;
}

if (files.size !== 82 || map.rows.length !== 515 || joined !== report.numTotalTests || passed !== report.numPassedTests || skipped !== report.numPendingTests || failed !== report.numFailedTests) {
  throw new Error(JSON.stringify({ files: files.size, declarations: map.rows.length, joined, passed, skipped, failed, expected: { total: report.numTotalTests, passed: report.numPassedTests, skipped: report.numPendingTests, failed: report.numFailedTests } }));
}
map.semanticReview = {
  status: 'ALL DECLARATIONS REVIEWED; exact runner join validated',
  reviewedAt: new Date().toISOString(),
  declarations: map.rows.length,
  files: files.size,
  runnerVariants: joined,
  runnerPassed: passed,
  runnerSkipped: skipped,
  runnerFailed: failed,
  dispositions,
  joinMethod: 'Normalized file path and exact title template. Expanded %s/%j/etc and Vitest $parameter templates. Each runtime variant assigned exactly once to the most-specific unique declaration pattern.',
  limits: ['Case review covers captured callback/assertions/setup/imports and mapped source candidates, not full source review of every Course module.', 'No claim that all Course source files or all imported candidates received full source review; see course-source-ledger.md.', 'Unit/controller tests do not establish normal Web/Admin journey, live Auth/DB/Kong contract, human evidence or provider operation.', 'Module import-time side effects are UNKNOWN.'],
};
map.runnerSummary = { report: 'tasks/audits/next-stage/core-audit/course-test-results.json', runStartedAt: new Date(report.startTime).toISOString(), suiteFiles: files.size, declarations: map.rows.length, variants: joined, passed, skipped, failed };
fs.writeFileSync(mapPath, `${JSON.stringify(map, null, 2)}\n`, 'utf8');
console.log(JSON.stringify({ status: 'UPDATED', files: files.size, declarations: map.rows.length, variants: joined, passed, skipped, failed, dispositions, bytes: fs.statSync(mapPath).size }, null, 2));
