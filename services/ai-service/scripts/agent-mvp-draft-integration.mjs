// Production-composed Development draft probe; synthetic decisions, no provider or native Apply.
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';
import pg from 'pg';
import { deriveAgentTaskId } from '@lms/nestjs-common';
import { resolveDevelopmentTarget, verifyDevelopmentTarget, targetEnvironment } from '../../../scripts/lib/development-targets.mjs';
import { loadLocalEnv, configureAiRuntimeEnvironment } from '../dist/runtime-bootstrap.js';

const root = path.resolve(import.meta.dirname, '../../..');
const launcherEnv = { ...process.env };
const args = process.argv.slice(2);
const selfCheckOnly = args.includes('--self-check');
const reconcileIndex = args.indexOf('--reconcile-only');
const taskIdsIndex = args.indexOf('--task-ids');
const valuePositions = new Set([reconcileIndex >= 0 ? reconcileIndex + 1 : -1, taskIdsIndex >= 0 ? taskIdsIndex + 1 : -1]);
const flags = new Set(['--self-check', '--reconcile-only', '--task-ids', '--interactive', '--changed-goal', '--verify-changed-goal', '--ssrc']);
assert(args.every((arg, index) => valuePositions.has(index) || flags.has(arg)), 'UNKNOWN_PROBE_ARGUMENT');
assert([selfCheckOnly, reconcileIndex >= 0, args.includes('--changed-goal'), args.includes('--ssrc')].filter(Boolean).length <= 1,
  'INCOMPATIBLE_CLI_MODE');
assert(taskIdsIndex < 0 || reconcileIndex >= 0, 'RECONCILE_MODE_REQUIRED');
assert(!(selfCheckOnly && reconcileIndex >= 0), 'INCOMPATIBLE_CLI_MODE');
let reconcileOptions;
if (reconcileIndex >= 0) {
  const baselineArg = args[reconcileIndex + 1];
  const taskIdsArg = taskIdsIndex >= 0 ? args[taskIdsIndex + 1] : undefined;
  assert(baselineArg && !baselineArg.startsWith('--'), 'RECONCILE_BASELINE_REQUIRED');
  assert(taskIdsArg && !taskIdsArg.startsWith('--'), 'RECONCILE_TASK_IDS_REQUIRED');
  const taskIds = taskIdsArg.split(',').map(value => value.trim());
  assert(taskIds.length > 0 && taskIds.length <= 16 && taskIds.every(value => /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/iu.test(value))
    && new Set(taskIds).size === taskIds.length, 'RECONCILE_TASK_IDS_INVALID');
  const baselinePath = path.resolve(root, baselineArg);
  assert(path.relative(root, baselinePath).startsWith('.tmp'), 'RECONCILE_BASELINE_MUST_BE_IN_TMP');
  reconcileOptions = { baselinePath, taskIds };
}
const scenario = args.includes('--ssrc') ? 'ssrc' : args.includes('--changed-goal') ? 'changed-goal' : 'clarification';
const runId = randomUUID(), requestId = process.env.CP4_CANCEL_REQUEST_ID ?? randomUUID(), actorId = 'nexedu-canonical-student-free';
const taskId = deriveAgentTaskId(actorId, requestId), replyId = randomUUID(), changeId = randomUUID(),
  cancelId = process.env.CP4_CANCEL_COMMAND_ID ?? randomUUID();
const goal = scenario === 'ssrc' ? 'SQL Python GraphQL'
  : scenario === 'clarification' ? 'Tôi muốn học lập trình nhưng chưa rõ nên chọn web hay dữ liệu.'
  : 'Tôi mới bắt đầu học SQL để phân tích dữ liệu với PostgreSQL, bốn giờ mỗi tuần trong sáu tuần.';
const answer = scenario === 'ssrc' ? 'SQL Python GraphQL; ưu tiên SQL để phân tích dữ liệu.'
  : 'Tôi chọn SQL với PostgreSQL, mới bắt đầu, bốn giờ mỗi tuần trong sáu tuần.';
const changedGoal = 'Tôi đổi mục tiêu sang JavaScript nền tảng để học web, năm giờ mỗi tuần trong sáu tuần; chưa lưu.';
const emit = value => process.stdout.write(`${JSON.stringify({ probe: 'CP4_DRAFT', scenario, runId, taskId, ...value })}\n`);
const diagnosticCodePattern = /^[A-Z][A-Z0-9_]{1,63}$/u;
const diagnosticTracePattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/iu;
const learningDiagnostics = [];
const failedApiTraceIds = [];
const failedApiTaskIds = [];
const emittedLearningDiagnosticKeys = new Set();
const childCloseObservations = new WeakMap();
function safeDiagnosticCode(value) { return typeof value === 'string' && diagnosticCodePattern.test(value) ? value : undefined; }
function safeDiagnosticTrace(value) { return typeof value === 'string' && diagnosticTracePattern.test(value) ? value : undefined; }
function parseSafeLearningDiagnostic(line) {
  if (typeof line !== 'string' || line.length > 8_192) return undefined;
  let value;
  try { value = JSON.parse(line); } catch { return undefined; }
  if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined;
  const error = value.error && typeof value.error === 'object' && !Array.isArray(value.error) ? value.error
    : value.err && typeof value.err === 'object' && !Array.isArray(value.err) ? value.err : {};
  const code = safeDiagnosticCode(value.code) ?? safeDiagnosticCode(value.errorCode) ?? safeDiagnosticCode(value.error_code)
    ?? safeDiagnosticCode(value.reason) ?? safeDiagnosticCode(error.code);
  const traceId = safeDiagnosticTrace(value.traceId) ?? safeDiagnosticTrace(value.trace_id);
  const requestId = safeDiagnosticTrace(value.requestId) ?? safeDiagnosticTrace(value.request_id);
  const taskId = safeDiagnosticTrace(value.taskId) ?? safeDiagnosticTrace(value.task_id);
  const phase = safeDiagnosticCode(value.phase) ?? safeDiagnosticCode(value.pathKind);
  const action = ['FEEDBACK', 'NEW_PROPOSAL'].includes(value.action) ? value.action : undefined;
  return code || traceId || requestId || taskId ? {
    ...(phase ? { phase } : {}), ...(action ? { action } : {}), ...(code ? { code } : {}),
    ...(traceId ? { traceId } : {}), ...(requestId ? { requestId } : {}), ...(taskId ? { taskId } : {}),
  } : undefined;
}
function recordLearningDiagnostic(line) {
  const diagnostic = parseSafeLearningDiagnostic(line);
  if (!diagnostic || learningDiagnostics.some(row => JSON.stringify(row) === JSON.stringify(diagnostic))) return;
  learningDiagnostics.push(diagnostic);
  if (learningDiagnostics.length > 12) learningDiagnostics.shift();
  emitCorrelatedLearningDiagnostic(diagnostic);
}
function diagnosticMatchesFailure(diagnostic, traceId, taskId) {
  return Boolean((traceId && diagnostic.traceId === traceId) || (taskId && diagnostic.taskId === taskId));
}
function emitCorrelatedLearningDiagnostic(diagnostic) {
  const failures = [
    ...failedApiTraceIds.map(traceId => ({ traceId, taskId: undefined })),
    ...failedApiTaskIds.map(taskId => ({ traceId: undefined, taskId })),
  ];
  if (!failures.some(failure => diagnosticMatchesFailure(diagnostic, failure.traceId, failure.taskId))) return;
  const key = JSON.stringify(diagnostic);
  if (emittedLearningDiagnosticKeys.has(key)) return;
  emittedLearningDiagnosticKeys.add(key);
  emit({ event: 'LEARNING_FAILURE_DIAGNOSTIC', ...diagnostic });
}
function diagnosticsForFailure(traceId, taskId) {
  if (!traceId && !taskId) return [];
  return learningDiagnostics.filter(row => diagnosticMatchesFailure(row, traceId, taskId)).slice(-4);
}
function recordFailedApi(traceId, taskId) {
  if (traceId && !failedApiTraceIds.includes(traceId)) {
    failedApiTraceIds.push(traceId);
    if (failedApiTraceIds.length > 8) failedApiTraceIds.shift();
  }
  if (taskId && !failedApiTaskIds.includes(taskId)) {
    failedApiTaskIds.push(taskId);
    if (failedApiTaskIds.length > 8) failedApiTaskIds.shift();
  }
  for (const diagnostic of learningDiagnostics) emitCorrelatedLearningDiagnostic(diagnostic);
}
function taskIdFromEndpoint(endpoint) {
  if (typeof endpoint !== 'string') return undefined;
  const match = /^tasks\/([0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12})(?:\/|$)/iu.exec(endpoint);
  return match ? safeDiagnosticTrace(match[1]) : undefined;
}
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
function childExited(child) { return child.exitCode !== null || child.signalCode !== null; }
function observeChildClose(child) {
  if (!child) return undefined;
  const existing = childCloseObservations.get(child);
  if (existing) return existing;
  let resolveClose;
  const observation = { closed: false, code: null, signal: null,
    promise: new Promise(resolve => { resolveClose = resolve; }) };
  child.once('close', (code, signal) => {
    observation.closed = true;
    observation.code = code;
    observation.signal = signal;
    resolveClose(observation);
  });
  childCloseObservations.set(child, observation);
  return observation;
}
function waitForChildClose(child, timeoutMs) {
  const observation = observeChildClose(child);
  if (!observation || observation.closed) return Promise.resolve(Boolean(observation?.closed));
  return new Promise(resolve => {
    const timer = setTimeout(() => finish(false), Math.max(0, timeoutMs));
    const finish = closed => { clearTimeout(timer); resolve(closed || observation.closed); };
    observation.promise.then(() => finish(true));
  });
}
function waitForChildExit(child, timeoutMs) {
  if (childExited(child)) return Promise.resolve(true);
  return new Promise(resolve => {
    let settled = false;
    const finish = exited => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      child.off('exit', onExit);
      resolve(exited || childExited(child));
    };
    const onExit = () => finish(true);
    const timer = setTimeout(() => finish(false), Math.max(0, timeoutMs));
    child.once('exit', onExit);
    if (childExited(child)) finish(true);
  });
}
function hasGracefulLearningStopProof(stop, stoppedEvent) {
  return stop?.gracefulRequested === true && stop.forced === false && stop.exitCode === 0 && stop.signalCode === null
    && stop.closeObserved === true && stop.closeCode === 0 && stop.closeSignal === null
    && stoppedEvent?.reason === 'STOP_PIPE' && stoppedEvent.drained === true;
}
async function stopOwnedChild(child, { requestStop, termTimeoutMs = 35_000, killTimeoutMs = 5_000 } = {}) {
  if (!child) return { exited: true, forced: false, exitCode: null, signalCode: null };
  const closeObservation = observeChildClose(child);
  let forced = false, gracefulRequested = false;
  if (!childExited(child)) {
    if (requestStop) {
      try { await requestStop(); gracefulRequested = true; } catch { /* The bounded wait still ends in forced termination. */ }
    } else child.kill('SIGTERM');
    if (!await waitForChildExit(child, termTimeoutMs)) {
      forced = true;
      child.kill('SIGKILL');
      if (!await waitForChildExit(child, killTimeoutMs)) {
        const error = new Error('OWNED_CHILD_STOP_FAILED');
        error.forced = forced;
        throw error;
      }
    }
  }
  assert(childExited(child), 'OWNED_CHILD_EXIT_NOT_OBSERVED');
  const closeObserved = await waitForChildClose(child, killTimeoutMs);
  assert(closeObserved, 'OWNED_CHILD_CLOSE_NOT_OBSERVED');
  return { exited: true, forced, gracefulRequested, exitCode: child.exitCode, signalCode: child.signalCode,
    closeObserved: closeObservation.closed, closeCode: closeObservation.code, closeSignal: closeObservation.signal };
}
function mergeStopArtifact(existing, update) {
  if (existing?.event === 'STOP' && update?.teardownFailure) return { ...existing, teardownFailure: update.teardownFailure };
  return update;
}
function writeStopArtifact(update) {
  const artifactDirectory = path.join(root, '.tmp/agent1-cp4');
  fs.mkdirSync(artifactDirectory, { recursive: true });
  const file = path.join(artifactDirectory, `${runId}-stop.json`);
  let existing;
  try { if (fs.existsSync(file)) existing = JSON.parse(fs.readFileSync(file, 'utf8')); } catch { /* Replace invalid owned artifact. */ }
  const artifact = mergeStopArtifact(existing, update);
  fs.writeFileSync(file, JSON.stringify(artifact));
  return artifact;
}
const local = !selfCheckOnly && !reconcileOptions ? Object.fromEntries(fs.readFileSync(path.join(root, '.env'), 'utf8').split(/\r?\n/)
  .filter(l => l && !l.startsWith('#') && l.includes('=')).map(l => { const at = l.indexOf('=');
    return [l.slice(0, at).trim(), l.slice(at + 1).trim().replace(/^['"]|['"]$/g, '')]; })) : {};
const inputs = !selfCheckOnly && !reconcileOptions ? createInterface({ input: process.stdin }) : undefined;
const inputIterator = inputs?.[Symbol.asyncIterator]();
async function checkpoint(event, data = {}) {
  emit({ event, ...data });
  if (process.argv.includes('--interactive')) assert.equal((await inputIterator.next()).value, 'continue', 'PROBE_STOPPED');
}
function assertSsrcBodies(input, prepared) {
  const expected = input.checkpoint.skills;
  assert.equal(expected?.length, 3, 'SSRC_THREE_PUBLIC_SKILLS_REQUIRED');
  const expectedIds = expected.map(skill => skill.roadmapId);
  assert.deepEqual(new Set(expectedIds), new Set(['roadmap.sql', 'roadmap.python', 'roadmap.graphql']));
  const searchIds = [...new Set(input.checkpoint.observations.filter(row => row.name === 'search_skills'
    && row.observation?.status === 'data').flatMap(row => row.observation.data.results.map(result => result.roadmapId)))];
  assert.deepEqual(expectedIds, searchIds.slice(0, 3), 'SSRC_SEARCH_ORDER_CHANGED');
  for (const body of [JSON.parse(prepared.countTokensBody).generateContentRequest, JSON.parse(prepared.generationBody)]) {
    const projected = JSON.parse(body.contents[0].parts[0].text).checkpoint;
    assert.deepEqual(projected.skills.map(skill => skill.roadmapId), expectedIds);
    for (const [index, skill] of expected.entries()) {
      assert.equal(projected.skills[index].scopeRead, true);
      assert.deepEqual(projected.skills[index].sourceRefs, [`ROADMAP:${skill.roadmapId}`]);
      assert.deepEqual(projected.skills[index].facts.scope, skill.facts.scope);
    }
    assert(body.systemInstruction.parts[0].text.includes('reuse answered preferences'), 'SSRC_Q_GUIDANCE_REQUIRED');
  }
  return { candidateIds: expectedIds, countBytes: Buffer.byteLength(prepared.countTokensBody),
    generateBytes: Buffer.byteLength(prepared.generationBody) };
}
async function hashes(owner) {
  const target = resolveDevelopmentTarget(owner); await verifyDevelopmentTarget(target);
  const db = new pg.Client({ connectionString: target.connectionString }); await db.connect();
  try {
    await db.query('BEGIN READ ONLY');
    const tables = (await db.query("SELECT tablename FROM pg_tables WHERE schemaname='public' AND tablename <> '_prisma_migrations' ORDER BY tablename")).rows;
    const result = { __rows: {} };
    for (const { tablename } of tables) {
      assert(/^[a-z0-9_]+$/.test(tablename));
      const rows = (await db.query(`SELECT md5(row_to_json(t)::text) AS hash,
        to_jsonb(t)->>'id' AS id,
        COALESCE(to_jsonb(t)->>'task_id', to_jsonb(t)->>'taskId') AS task_id,
        COALESCE(to_jsonb(t)->>'owner_id', to_jsonb(t)->>'ownerId') AS owner_id,
        COALESCE(to_jsonb(t)->>'request_id', to_jsonb(t)->>'requestId') AS request_id,
        COALESCE(to_jsonb(t)->>'caller_service', to_jsonb(t)->>'callerService') AS caller_service,
        COALESCE(to_jsonb(t)->>'request_row_id', to_jsonb(t)->>'requestRowId') AS request_row_id,
        COALESCE(to_jsonb(t)->>'state', to_jsonb(t)->>'delivery_state', to_jsonb(t)->>'deliveryState', to_jsonb(t)->>'status') AS state,
        COALESCE(to_jsonb(t)->>'target_id', to_jsonb(t)->>'targetId', to_jsonb(t)->'job'->>'targetId', to_jsonb(t)->'job'->>'target_id') AS job_target_id,
        to_jsonb(t)->'job'->>'kind' AS job_kind,
        COALESCE(to_jsonb(t)->>'current_operation_id', to_jsonb(t)->>'currentOperationId') AS current_operation_id,
        COALESCE(to_jsonb(t)->'checkpoint'->>'pendingAiRequestId', to_jsonb(t)->'checkpoint'->>'pending_ai_request_id') AS pending_ai_request_id,
        (NULLIF(COALESCE(to_jsonb(t)->'checkpoint'->'pendingOwnerPrepare', to_jsonb(t)->'checkpoint'->'pending_owner_prepare'), 'null'::jsonb) IS NOT NULL) AS has_pending_owner_prepare,
        (COALESCE(to_jsonb(t)->>'workerSlot', to_jsonb(t)->>'worker_slot') IS NOT NULL) AS has_worker_slot,
        COALESCE(to_jsonb(t)->>'decisionCount', to_jsonb(t)->>'decision_count') AS decision_count,
        COALESCE(to_jsonb(t)->>'toolCount', to_jsonb(t)->>'tool_count') AS tool_count,
        to_jsonb(t)->'outcome'->>'reason' AS outcome_reason,
        COALESCE(to_jsonb(t)->>'operation_id', to_jsonb(t)->>'operationId') AS operation_id,
        (COALESCE(to_jsonb(t)->>'grant_at', to_jsonb(t)->>'grantAt') IS NOT NULL) AS has_grant,
        (COALESCE(to_jsonb(t)->>'grant_fence', to_jsonb(t)->>'grantFence', to_jsonb(t)->>'grant_control_epoch', to_jsonb(t)->>'grantControlEpoch') IS NOT NULL) AS has_grant_fence,
        (COALESCE(to_jsonb(t)->>'receipt_key', to_jsonb(t)->>'receiptKey') IS NOT NULL) AS has_receipt,
        (COALESCE(to_jsonb(t)->>'plan_id', to_jsonb(t)->>'planId') IS NOT NULL) AS has_plan,
        (COALESCE(to_jsonb(t)->>'native_receipt_ref', to_jsonb(t)->>'nativeReceiptRef') IS NOT NULL) AS has_native_receipt,
        (COALESCE(to_jsonb(t)->>'commit_proof', to_jsonb(t)->>'commitProof') IS NOT NULL) AS has_commit_proof,
        (COALESCE(to_jsonb(t)->>'confirmation_request_id', to_jsonb(t)->>'confirmationRequestId',
          to_jsonb(t)->>'confirmation_request_hash', to_jsonb(t)->>'confirmationRequestHash') IS NOT NULL) AS has_confirmation,
        (COALESCE(to_jsonb(t)->>'writer_permit_id', to_jsonb(t)->>'writerPermitId', to_jsonb(t)->>'permit_id', to_jsonb(t)->>'permitId') IS NOT NULL) AS has_writer_permit
        FROM "${tablename}" t ORDER BY 1`)).rows.map(row => ({
          ...row,
          has_grant: row.has_grant === true,
          has_grant_fence: row.has_grant_fence === true,
          has_receipt: row.has_receipt === true,
          has_plan: row.has_plan === true,
          has_native_receipt: row.has_native_receipt === true,
          has_commit_proof: row.has_commit_proof === true,
          has_confirmation: row.has_confirmation === true,
          has_writer_permit: row.has_writer_permit === true,
          has_pending_owner_prepare: row.has_pending_owner_prepare === true,
          has_worker_slot: row.has_worker_slot === true,
        }));
      result[tablename] = rows.map(row => row.hash);
      result.__rows[tablename] = rows;
    }
    await db.query('ROLLBACK'); return result;
  } finally { await db.end(); }
}

async function assertPrismaAiTarget(db, target) {
  const url = new URL(target.connectionString);
  const expectedDatabase = decodeURIComponent(url.pathname.replace(/^\//u, ''));
  const expectedSchema = url.searchParams.get('schema') || 'public';
  const rows = await db.$queryRaw`SELECT current_database()::text AS database, current_schema()::text AS schema`;
  assert.equal(rows.length, 1, 'PRISMA_DATABASE_TARGET_READBACK_REQUIRED');
  assert.equal(rows[0].database, expectedDatabase, 'PRISMA_DATABASE_TARGET_DATABASE_MISMATCH');
  assert.equal(rows[0].schema, expectedSchema, 'PRISMA_DATABASE_TARGET_SCHEMA_MISMATCH');
  return { database: expectedDatabase, schema: expectedSchema };
}

const historicalSnapshotPath = owner => path.join(root, `.tmp/agent1-functional/final-${owner}-hashes.json`);
function snapshotTables(snapshot, label, requireRows = false) {
  assert(snapshot && typeof snapshot === 'object' && !Array.isArray(snapshot), `SNAPSHOT_INVALID:${label}`);
  const entries = Object.entries(snapshot).filter(([key]) => key !== '__rows');
  assert(entries.length > 0 && entries.every(([, value]) => Array.isArray(value)), `SNAPSHOT_TABLE_ARRAYS_REQUIRED:${label}`);
  for (const [table, values] of entries) assert(values.every(value => typeof value === 'string' && /^[a-f0-9]{32}$/iu.test(value)),
    `SNAPSHOT_HASH_INVALID:${label}:${table}`);
  const tables = Object.fromEntries(entries);
  if (requireRows) {
    assert(snapshot.__rows && typeof snapshot.__rows === 'object' && !Array.isArray(snapshot.__rows), `SNAPSHOT_ROW_METADATA_REQUIRED:${label}`);
    assert.deepEqual(Object.keys(snapshot.__rows).sort(), Object.keys(tables).sort(), `SNAPSHOT_ROW_METADATA_TABLES_MISMATCH:${label}`);
    for (const [table, hashes] of Object.entries(tables)) {
      const rows = snapshot.__rows[table];
      assert(Array.isArray(rows) && rows.length === hashes.length && rows.every(row => row && typeof row.hash === 'string'),
        `SNAPSHOT_ROW_METADATA_INVALID:${label}:${table}`);
      assert.deepEqual(rows.map(row => row.hash), hashes, `SNAPSHOT_ROW_METADATA_HASH_MISMATCH:${label}:${table}`);
    }
  }
  return tables;
}

function snapshotHashArrays(snapshot) {
  return Object.fromEntries(Object.entries(snapshot).filter(([key, value]) => key !== '__rows' && Array.isArray(value)));
}

function readHistoricalSnapshot(owner, file = historicalSnapshotPath(owner), exists = fs.existsSync) {
  assert(exists(file), `H13_SNAPSHOT_REQUIRED:${owner}`);
  let snapshot;
  try { snapshot = JSON.parse(fs.readFileSync(file, 'utf8')); }
  catch { throw new Error(`H13_SNAPSHOT_INVALID:${owner}`); }
  snapshotTables(snapshot, `H13:${owner}`);
  return snapshot;
}

function hashCounts(hashes) {
  const counts = new Map();
  for (const hash of hashes) counts.set(hash, (counts.get(hash) ?? 0) + 1);
  return counts;
}

function assertSnapshotPreserves(owner, historical, snapshot, label) {
  const historicalTables = snapshotTables(historical, `H13:${owner}`);
  const snapshotHashTables = snapshotTables(snapshot, `${label}:${owner}`);
  assert.deepEqual(Object.keys(snapshotHashTables).sort(), Object.keys(historicalTables).sort(), `H13_TABLE_SET_MISMATCH:${owner}`);
  for (const [table, hashes] of Object.entries(historicalTables)) {
    const available = hashCounts(snapshotHashTables[table]);
    for (const hash of hashes) {
      const count = available.get(hash) ?? 0;
      assert(count > 0, `H13_HISTORY_MISSING:${owner}:${table}`);
      available.set(hash, count - 1);
    }
  }
}

const allowedDeltaTables = {
  ai: new Set(['learning_operator_tasks', 'ai_agent_job_outbox', 'learning_operator_operations']),
  learning: new Set(['agent_owner_task_fences', 'agent_owner_commands']),
};

function rowTargetTaskId(owner, table, row) {
  if (owner === 'ai' && table === 'learning_operator_tasks') return row.id;
  if (owner === 'ai' && table === 'ai_agent_job_outbox') return row.job_target_id;
  if (owner === 'ai' && table === 'learning_operator_operations') return row.task_id;
  if (owner === 'learning' && ['agent_owner_task_fences', 'agent_owner_commands'].includes(table)) return row.task_id ?? row.id;
  return undefined;
}

function assertNoEffectFlags(row, label) {
  const has = (snake, camel) => row[snake] === true || row[camel] === true;
  assert(!has('has_grant', 'hasGrant') && !has('has_grant_fence', 'hasGrantFence') && !has('has_receipt', 'hasReceipt')
    && !has('has_plan', 'hasPlan') && !has('has_native_receipt', 'hasNativeReceipt')
    && !has('has_commit_proof', 'hasCommitProof') && !has('has_confirmation', 'hasConfirmation'),
  `OWNER_EFFECT_EVIDENCE_PRESENT:${label}:${row.id ?? row.task_id}`);
}

function assertSyntheticPartialCleanupProof(proof, expectedOwnerId, { requireOwnerCancelled = false } = {}) {
  const { task, operations, owner } = proof;
  assert.equal(task.ownerId, expectedOwnerId, `PARTIAL_CLEANUP_OWNER_MISMATCH:${task.id}`);
  assert.equal(task.status, 'PARTIAL', `PARTIAL_CLEANUP_TASK_STATE:${task.id}`);
  assert.equal(task.outcomeReason, 'UNAVAILABLE', `PARTIAL_CLEANUP_OUTCOME_UNSAFE:${task.id}`);
  assert(typeof task.pendingAiRequestId === 'string' && diagnosticTracePattern.test(task.pendingAiRequestId),
    `PARTIAL_CLEANUP_LOCATOR_REQUIRED:${task.id}`);
  assert(!task.hasWorkerSlot && !task.currentOperationId && !task.hasPendingOwnerPrepare,
    `PARTIAL_CLEANUP_ACTIVE_WORK_REQUIRED_CLEAR:${task.id}`);
  assert.equal(proof.providerRequestRows, 0, `PARTIAL_CLEANUP_PROVIDER_REQUEST_PRESENT:${task.id}`);
  assert.equal(proof.providerAttemptRows, 0, `PARTIAL_CLEANUP_PROVIDER_ATTEMPT_PRESENT:${task.id}`);
  assert.equal(proof.operatorUsageRows, 0, `PARTIAL_CLEANUP_USAGE_PRESENT:${task.id}`);
  assert(operations.every(row => (!row.ownerId || row.ownerId === expectedOwnerId) && ['REJECTED', 'REVOKED'].includes(row.state)),
    `PARTIAL_CLEANUP_AI_OPERATION_LIVE:${task.id}`);
  operations.forEach(row => assertNoEffectFlags(row, `ai:learning_operator_operations:${task.id}`));
  assert(owner.fence && owner.fence.ownerId === expectedOwnerId, `PARTIAL_CLEANUP_OWNER_FENCE_MISSING:${task.id}`);
  assert(['ADMITTED', 'ACTIVE', 'CANCELLED'].includes(owner.fence.state), `PARTIAL_CLEANUP_OWNER_FENCE_STATE:${task.id}`);
  assert(!owner.fence.currentOperationId && !owner.fence.hasWriterPermit, `PARTIAL_CLEANUP_OWNER_FENCE_EFFECT:${task.id}`);
  assert.equal(owner.writerPermitRequestRows, 0, `PARTIAL_CLEANUP_WRITER_PERMIT_REQUEST_PRESENT:${task.id}`);
  assert(owner.commands.every(row => (!row.ownerId || row.ownerId === expectedOwnerId) && ['PREPARED', 'REVOKED'].includes(row.state)),
    `PARTIAL_CLEANUP_OWNER_COMMAND_LIVE:${task.id}`);
  owner.commands.forEach(row => assertNoEffectFlags(row, `learning:agent_owner_commands:${task.id}`));
  const operationIds = new Set(operations.filter(row => ['REJECTED', 'REVOKED'].includes(row.state)).map(row => row.id).filter(Boolean));
  assert(owner.commands.every(row => operationIds.has(row.operationId ?? row.operation_id)),
    'PARTIAL_CLEANUP_OWNER_COMMAND_OPERATION_MISMATCH');
  if (requireOwnerCancelled) {
    assert.equal(owner.fence.state, 'CANCELLED', `PARTIAL_CLEANUP_OWNER_FENCE_NOT_CANCELLED:${task.id}`);
    assert(owner.commands.every(row => row.state === 'REVOKED'), `PARTIAL_CLEANUP_OWNER_COMMAND_NOT_REVOKED:${task.id}`);
  } else if (owner.fence.state === 'CANCELLED') {
    assert(owner.commands.every(row => row.state === 'REVOKED'), `PARTIAL_CLEANUP_OWNER_COMMAND_NOT_REVOKED:${task.id}`);
  }
  return true;
}

async function readSyntheticPartialCleanupProof(db, taskId, expectedOwnerId) {
  const ai = await db.$transaction(async tx => {
    await tx.$executeRaw`SET TRANSACTION READ ONLY`;
    const task = await tx.learningOperatorTask.findUnique({ where: { id: taskId }, select: {
      id: true, ownerId: true, requestId: true, status: true, taskRevision: true, workerSlot: true,
      currentOperationId: true, checkpoint: true, outcome: true,
    } });
    assert(task, `PARTIAL_CLEANUP_TASK_MISSING:${taskId}`);
    const pendingAiRequestId = typeof task.checkpoint?.pendingAiRequestId === 'string' ? task.checkpoint.pendingAiRequestId : null;
    const providerRequest = pendingAiRequestId ? await tx.aiProviderRequest.findUnique({
      where: { callerService_requestId: { callerService: 'ai-service', requestId: pendingAiRequestId } },
      select: { id: true, attempts: { select: { id: true } } },
    }) : null;
    const [operatorUsageRows, operations] = await Promise.all([
      tx.learningOperatorUsageAttempt.count({ where: { taskId } }),
      tx.learningOperatorOperation.findMany({ where: { taskId }, select: {
        id: true, ownerId: true, status: true, grantAt: true, grantFence: true, receiptKey: true, planId: true, proof: true,
      } }),
    ]);
    return {
      task: { id: task.id, ownerId: task.ownerId, requestId: task.requestId, status: task.status,
        revision: task.taskRevision, pendingAiRequestId, currentOperationId: task.currentOperationId,
        hasPendingOwnerPrepare: task.checkpoint?.pendingOwnerPrepare !== undefined && task.checkpoint?.pendingOwnerPrepare !== null,
        hasWorkerSlot: task.workerSlot !== null, outcomeReason: task.outcome?.reason ?? null },
      providerRequestRows: providerRequest ? 1 : 0, providerAttemptRows: providerRequest?.attempts.length ?? 0,
      operatorUsageRows,
      operations: operations.map(row => ({ id: row.id, ownerId: row.ownerId, state: row.status, hasGrant: row.grantAt !== null, hasGrantFence: row.grantFence !== null,
        hasReceipt: row.receiptKey !== null, hasPlan: row.planId !== null, hasProof: row.proof !== null,
        hasNativeReceipt: false, hasCommitProof: row.proof !== null, hasConfirmation: false })),
    };
  }, { timeout: 15_000 });

  const target = resolveDevelopmentTarget('learning'); await verifyDevelopmentTarget(target);
  const ownerDb = new pg.Client({ connectionString: target.connectionString, connectionTimeoutMillis: 8_000, query_timeout: 12_000 });
  await ownerDb.connect();
  let owner;
  try {
    await ownerDb.query('BEGIN READ ONLY');
    const fence = (await ownerDb.query(`SELECT owner_id,status,current_operation_id,(writer_permit_id IS NOT NULL) AS has_writer_permit
      FROM agent_owner_task_fences WHERE task_id=$1`, [taskId])).rows[0] ?? null;
    const commands = (await ownerDb.query(`SELECT owner_id,operation_id,state,(confirmation_request_id IS NOT NULL) AS has_confirmation,
      (grant_at IS NOT NULL) AS has_grant,(grant_control_epoch IS NOT NULL) AS has_grant_fence,
      (native_receipt_ref IS NOT NULL) AS has_native_receipt,(commit_proof IS NOT NULL) AS has_commit_proof
      FROM agent_owner_commands WHERE task_id=$1 ORDER BY proposal_revision`, [taskId])).rows;
    const permits = await ownerDb.query(`SELECT owner_id FROM agent_owner_writer_permit_requests WHERE task_id=$1`, [taskId]);
    owner = { fence: fence ? { ownerId: fence.owner_id, state: fence.status, currentOperationId: fence.current_operation_id,
      hasWriterPermit: fence.has_writer_permit } : null,
      commands: commands.map(row => ({ ownerId: row.owner_id, operationId: row.operation_id, state: row.state, hasConfirmation: row.has_confirmation, hasGrant: row.has_grant,
        hasGrantFence: row.has_grant_fence, hasNativeReceipt: row.has_native_receipt, hasReceipt: row.has_native_receipt,
        hasPlan: false, hasCommitProof: row.has_commit_proof })), writerPermitRequestRows: permits.rows.length };
    await ownerDb.query('ROLLBACK');
  } finally { await ownerDb.query('ROLLBACK').catch(() => {}); await ownerDb.end(); }
  const proof = { ...ai, owner };
  assertSyntheticPartialCleanupProof(proof, expectedOwnerId);
  return proof;
}

function assertAllowedAddition(owner, table, row, taskIds, expectedOwnerId) {
  assert(allowedDeltaTables[owner]?.has(table), `UNEXPECTED_NEW_ROW:${owner}:${table}`);
  const targetTaskId = rowTargetTaskId(owner, table, row);
  assert(taskIds.includes(targetTaskId), `FOREIGN_NEW_ROW:${owner}:${table}`);
  if (owner !== 'ai' || table !== 'ai_agent_job_outbox') assert.equal(row.owner_id, expectedOwnerId, `OWNER_MISMATCH:${owner}:${table}`);
  if (owner === 'ai' && table === 'learning_operator_tasks') {
    assert.equal(row.id, targetTaskId);
    assert(typeof row.request_id === 'string' && diagnosticTracePattern.test(row.request_id), 'TASK_REQUEST_ID_REQUIRED');
    assert.equal(row.id, deriveAgentTaskId(expectedOwnerId, row.request_id), 'TASK_REQUEST_BINDING_MISMATCH');
    assert(['CANCELLED', 'PARTIAL'].includes(row.state), `TASK_STATE_UNSAFE:${row.id}`);
    assertNoEffectFlags(row, `${owner}:${table}`);
    if (row.state === 'PARTIAL') {
      assert(typeof row.pending_ai_request_id === 'string' && diagnosticTracePattern.test(row.pending_ai_request_id)
        && row.outcome_reason === 'UNAVAILABLE' && !row.current_operation_id && !row.has_pending_owner_prepare && !row.has_worker_slot,
      `PARTIAL_TASK_CLEANUP_PROOF_REQUIRED:${row.id}`);
    } else {
      assert(!row.has_worker_slot && !row.has_pending_owner_prepare && !row.pending_ai_request_id,
        `TASK_ACTIVE_LOCATOR_PRESENT:${row.id}`);
    }
  } else if (owner === 'ai' && table === 'ai_agent_job_outbox') {
    assert.equal(row.job_kind, 'RUN_OPERATOR', `JOB_KIND_UNSAFE:${row.job_target_id}`);
    assert.equal(row.state, 'COMPLETE', `JOB_STATE_UNSAFE:${row.job_target_id}`);
    assertNoEffectFlags(row, `${owner}:${table}`);
  } else if (owner === 'ai' && table === 'learning_operator_operations') {
    assert(['DRAFT', 'REJECTED', 'REVOKED'].includes(row.state), `OPERATION_STATE_UNSAFE:${row.id}`);
    assertNoEffectFlags(row, `${owner}:${table}`);
  } else if (owner === 'learning' && table === 'agent_owner_task_fences') {
    assert(['ADMITTED', 'ACTIVE', 'CANCELLED'].includes(row.state), `OWNER_FENCE_STATE_UNSAFE:${row.task_id}`);
    assert(!row.has_writer_permit, `OWNER_FENCE_WRITER_PERMIT_PRESENT:${row.task_id}`);
  } else if (owner === 'learning' && table === 'agent_owner_commands') {
    assert(['PREPARED', 'REVOKED'].includes(row.state), `OWNER_COMMAND_STATE_UNSAFE:${row.id}`);
    assertNoEffectFlags(row, `${owner}:${table}`);
  }
}

function differenceRows(owner, table, beforeHashes, afterSnapshot) {
  const counts = hashCounts(beforeHashes);
  const afterRows = afterSnapshot.__rows?.[table];
  assert(Array.isArray(afterRows), `FINAL_ROW_METADATA_REQUIRED:${owner}:${table}`);
  const added = [];
  for (const row of afterRows) {
    const count = counts.get(row.hash) ?? 0;
    if (count > 0) counts.set(row.hash, count - 1);
    else added.push(row);
  }
  const removed = [...counts.values()].reduce((total, count) => total + count, 0);
  assert.equal(removed, 0, `BASELINE_ROW_CHANGED_OR_DELETED:${owner}:${table}`);
  return added;
}

function assertTaskTargetsAreNew(taskIds, baselineTaskHashes, finalTaskRows) {
  const finalById = new Map(finalTaskRows.map(row => [row.id, row]));
  const baseline = new Set(baselineTaskHashes);
  for (const taskId of taskIds) {
    const row = finalById.get(taskId);
    assert(row, 'TASK_TARGET_ROW_MISSING');
    assert(!baseline.has(row.hash), 'TASK_TARGET_PREEXISTS_IN_BASELINE');
  }
}

function assertCurrentTargets(aiSnapshot, learningSnapshot, taskIds, expectedOwnerId) {
  const ai = aiSnapshot.__rows, learning = learningSnapshot.__rows;
  for (const targetId of taskIds) {
    const taskRows = ai.learning_operator_tasks.filter(row => row.id === targetId);
    assert.equal(taskRows.length, 1, `TASK_ROW_COUNT:${targetId}`);
    const task = taskRows[0];
    assert(typeof task.request_id === 'string' && diagnosticTracePattern.test(task.request_id), 'TASK_REQUEST_ID_REQUIRED');
    assert.equal(task.id, deriveAgentTaskId(expectedOwnerId, task.request_id), 'TASK_REQUEST_BINDING_MISMATCH');
    assert.equal(task.owner_id, expectedOwnerId, `TASK_OWNER_MISMATCH:${targetId}`);
    assert(['CANCELLED', 'PARTIAL'].includes(task.state), `TASK_STATE_UNSAFE:${targetId}`);
    assertNoEffectFlags(task, 'ai:learning_operator_tasks');
    if (task.state !== 'PARTIAL') assert(!task.has_worker_slot && !task.has_pending_owner_prepare && !task.pending_ai_request_id,
      `TASK_ACTIVE_LOCATOR_PRESENT:${targetId}`);

    const jobs = ai.ai_agent_job_outbox.filter(row => row.job_target_id === targetId);
    assert(jobs.length > 0 && jobs.length <= 6, `JOB_ROW_COUNT:${targetId}`);
    for (const job of jobs) assertAllowedAddition('ai', 'ai_agent_job_outbox', job, taskIds, expectedOwnerId);

    const operations = ai.learning_operator_operations.filter(row => row.task_id === targetId);
    assert(operations.length <= 2, `OPERATION_ROW_COUNT:${targetId}`);
    for (const operation of operations) assertAllowedAddition('ai', 'learning_operator_operations', operation, taskIds, expectedOwnerId);
    if (task.state === 'CANCELLED') {
      if (task.current_operation_id) {
        const referencedOperation = operations.find(row => row.id === task.current_operation_id);
        assert(referencedOperation?.state === 'REVOKED', `CANCELLED_TASK_HAS_LIVE_OPERATION:${targetId}`);
        assertNoEffectFlags(referencedOperation, 'ai:learning_operator_operations');
      }
      assert(operations.every(row => ['REJECTED', 'REVOKED'].includes(row.state)), `CANCELLED_TASK_HAS_LIVE_OPERATION:${targetId}`);
    } else {
      assert(!task.current_operation_id, `PARTIAL_TASK_CURRENT_OPERATION_PRESENT:${targetId}`);
      assert(operations.every(row => ['REJECTED', 'REVOKED'].includes(row.state)), `PARTIAL_TASK_HAS_LIVE_OPERATION:${targetId}`);
    }

    const fences = learning.agent_owner_task_fences.filter(row => (row.task_id ?? row.id) === targetId);
    assert.equal(fences.length, 1, `OWNER_FENCE_ROW_COUNT:${targetId}`);
    const fence = fences[0];
    assert.equal(fence.owner_id, expectedOwnerId, `OWNER_FENCE_OWNER_MISMATCH:${targetId}`);
    assert(['ADMITTED', 'ACTIVE', 'CANCELLED'].includes(fence.state), `OWNER_FENCE_STATE_UNSAFE:${targetId}`);
    assert(!fence.has_writer_permit, `OWNER_FENCE_WRITER_PERMIT_PRESENT:${targetId}`);
    if (task.state === 'CANCELLED') assert(['CANCELLED', 'ADMITTED'].includes(fence.state)
      && fence.current_operation_id == null, `CANCELLED_OWNER_FENCE_UNSAFE:${targetId}`);

    const commands = learning.agent_owner_commands.filter(row => row.task_id === targetId);
    assert(commands.length <= 2, `OWNER_COMMAND_ROW_COUNT:${targetId}`);
    for (const command of commands) assertAllowedAddition('learning', 'agent_owner_commands', command, taskIds, expectedOwnerId);
    if (task.state === 'CANCELLED') {
      const terminalOperationIds = new Set(operations.filter(row => ['REJECTED', 'REVOKED'].includes(row.state)).map(row => row.id));
      assert(commands.every(row => terminalOperationIds.has(row.operation_id)), 'CANCELLED_OWNER_COMMAND_OPERATION_MISMATCH');
      assert(commands.every(row => row.state === 'REVOKED'), `CANCELLED_TASK_HAS_LIVE_OWNER_COMMAND:${targetId}`);
      if (task.current_operation_id) assert(commands.some(row => row.operation_id === task.current_operation_id && row.state === 'REVOKED'),
        `CANCELLED_OWNER_COMMAND_LOCATOR_MISMATCH:${targetId}`);
    }
    if (task.state === 'PARTIAL') {
      const pendingRequestId = task.pending_ai_request_id;
      const providerRequests = ai.ai_provider_requests.filter(row => row.caller_service === 'ai-service' && row.request_id === pendingRequestId);
      const providerRequestRowIds = providerRequests.map(row => row.id);
      const providerAttempts = ai.ai_provider_attempts.filter(row => providerRequestRowIds.includes(row.request_row_id));
      const usageRows = ai.learning_operator_usage_attempts.filter(row => row.task_id === targetId);
      const permitRows = learning.agent_owner_writer_permit_requests.filter(row => row.task_id === targetId);
      assertSyntheticPartialCleanupProof({
        task: { id: targetId, ownerId: task.owner_id, status: task.state, outcomeReason: task.outcome_reason,
          pendingAiRequestId: pendingRequestId, hasWorkerSlot: task.has_worker_slot,
          currentOperationId: task.current_operation_id, hasPendingOwnerPrepare: task.has_pending_owner_prepare },
        providerRequestRows: providerRequests.length, providerAttemptRows: providerAttempts.length,
        operatorUsageRows: usageRows.length, operations,
        owner: { fence: { ownerId: fence.owner_id, state: fence.state, currentOperationId: fence.current_operation_id,
          hasWriterPermit: fence.has_writer_permit }, commands, writerPermitRequestRows: permitRows.length },
      }, expectedOwnerId, { requireOwnerCancelled: true });
    }
  }
}

function reconcileSnapshots(baseline, final, historical, taskIds, expectedOwnerId = actorId) {
  const added = { ai: {}, learning: {} };
  for (const owner of ['ai', 'learning']) {
    const beforeTables = snapshotTables(baseline[owner], `BASELINE:${owner}`);
    const afterTables = snapshotTables(final[owner], `FINAL:${owner}`, true);
    assertSnapshotPreserves(owner, historical[owner], baseline[owner], 'BASELINE');
    assertSnapshotPreserves(owner, historical[owner], final[owner], 'FINAL');
    assert.deepEqual(Object.keys(afterTables).sort(), Object.keys(beforeTables).sort(), `BASELINE_TABLE_SET_CHANGED:${owner}`);
    for (const table of Object.keys(beforeTables)) {
      const rows = differenceRows(owner, table, beforeTables[table], final[owner]);
      if (rows.length) {
        for (const row of rows) assertAllowedAddition(owner, table, row, taskIds, expectedOwnerId);
        added[owner][table] = rows;
      }
    }
  }
  assert.deepEqual(final.ai.ai_provider_requests, baseline.ai.ai_provider_requests, 'PROVIDER_REQUESTS_CHANGED');
  assert.deepEqual(final.ai.ai_provider_attempts, baseline.ai.ai_provider_attempts, 'PROVIDER_ATTEMPTS_CHANGED');
  assert.deepEqual(final.ai.ai_provider_daily_usage, baseline.ai.ai_provider_daily_usage, 'PROVIDER_USAGE_CHANGED');
  assert.deepEqual(final.ai.learning_operator_usage_attempts, baseline.ai.learning_operator_usage_attempts, 'OPERATOR_USAGE_CHANGED');
  assert.deepEqual(final.learning.personal_roadmaps, baseline.learning.personal_roadmaps, 'NATIVE_ROADMAPS_CHANGED');
  assert.deepEqual(final.learning.personal_roadmap_commands, baseline.learning.personal_roadmap_commands, 'NATIVE_ROADMAP_COMMANDS_CHANGED');
  assert.deepEqual(final.learning.agent_owner_writer_permit_requests, baseline.learning.agent_owner_writer_permit_requests, 'WRITER_PERMITS_CHANGED');
  assertTaskTargetsAreNew(taskIds, snapshotTables(baseline.ai, 'BASELINE:ai').learning_operator_tasks,
    final.ai.__rows.learning_operator_tasks);
  assertCurrentTargets(final.ai, final.learning, taskIds, expectedOwnerId);
  const summary = {};
  for (const owner of ['ai', 'learning']) summary[owner] = Object.fromEntries(Object.entries(added[owner]).map(([table, rows]) => [table, {
    count: rows.length, addedIds: rows.map(row => row.id ?? row.task_id ?? row.job_target_id), rows,
  }]));
  return summary;
}

async function selfCheck() {
  const skills = ['roadmap.sql', 'roadmap.python', 'roadmap.graphql'].map(roadmapId => ({ roadmapId,
    scopeRead: true, facts: { scope: { audience: 'public fixture' } }, sourceRefs: [`ROADMAP:${roadmapId}`] }));
  const body = { contents: [{ parts: [{ text: JSON.stringify({ checkpoint: { skills } }) }] }],
    systemInstruction: { parts: [{ text: 'reuse answered preferences' }] } };
  const prepared = { countTokensBody: JSON.stringify({ generateContentRequest: body }), generationBody: JSON.stringify(body) };
  const observations = [{ name: 'search_skills', observation: { status: 'data', data: {
    results: skills.map(({ roadmapId }) => ({ roadmapId })) } } }];
  assert.equal(assertSsrcBodies({ checkpoint: { skills, observations } }, prepared).candidateIds.length, 3);
  assert.throws(() => assertSsrcBodies({ checkpoint: { skills: skills.slice(1) } }, prepared), /SSRC_THREE_PUBLIC_SKILLS_REQUIRED/u);
  assert.throws(() => assertSsrcBodies({ checkpoint: { skills: [...skills].reverse(), observations } }, prepared), /SSRC_SEARCH_ORDER_CHANGED/u);
  const absent = path.join(root, '.tmp', '__missing_h13_snapshot__.json');
  assert.throws(() => readHistoricalSnapshot('ai', absent, () => false), /H13_SNAPSHOT_REQUIRED:ai/u);
  const syntheticRequestId = '11111111-1111-4111-8111-111111111111';
  const task = deriveAgentTaskId(actorId, syntheticRequestId);
  assert.doesNotThrow(() => assertTaskTargetsAreNew([task], [], [{ id: task, hash: 'a'.repeat(32) }]));
  assert.throws(() => assertTaskTargetsAreNew([task], ['a'.repeat(32)], [{ id: task, hash: 'a'.repeat(32) }]), /TASK_TARGET_PREEXISTS_IN_BASELINE/u);
  assert.throws(() => assertTaskTargetsAreNew([task], [], []), /TASK_TARGET_ROW_MISSING/u);
  assert.doesNotThrow(() => assertAllowedAddition('ai', 'learning_operator_tasks', {
    id: task, task_id: null, owner_id: actorId, request_id: syntheticRequestId, state: 'CANCELLED', job_target_id: null, job_kind: null,
    current_operation_id: null,
    has_grant: false, has_grant_fence: false, has_receipt: false, has_native_receipt: false,
    has_commit_proof: false, has_confirmation: false, has_writer_permit: false,
  }, [task], actorId));
  assert.doesNotThrow(() => assertAllowedAddition('ai', 'learning_operator_operations', {
    id: '33333333-3333-4333-8333-333333333333', task_id: task, owner_id: actorId, state: 'REJECTED',
    has_grant: false, has_grant_fence: false, has_receipt: false, has_native_receipt: false,
    has_commit_proof: false, has_confirmation: false,
  }, [task], actorId));
  assert.doesNotThrow(() => assertAllowedAddition('learning', 'agent_owner_commands', {
    id: '22222222-2222-4222-8222-222222222222', task_id: task, owner_id: actorId, state: 'PREPARED',
    has_grant: false, has_grant_fence: false, has_receipt: false, has_native_receipt: false,
    has_commit_proof: false, has_confirmation: false, has_writer_permit: false,
  }, [task], actorId));
  assert.throws(() => differenceRows('ai', 'ai_provider_requests', ['a'.repeat(32)], { __rows: { ai_provider_requests: [] } }),
    /BASELINE_ROW_CHANGED_OR_DELETED:ai:ai_provider_requests/u);
  assert.throws(() => assertAllowedAddition('ai', 'ai_provider_requests', { id: 'fixture', owner_id: null }, [task], actorId),
    /UNEXPECTED_NEW_ROW:ai:ai_provider_requests/u);
  assert.throws(() => assertAllowedAddition('learning', 'agent_owner_commands', {
    id: 'fixture', task_id: task, owner_id: actorId, state: 'COMMITTED', has_grant: true, has_grant_fence: false,
    has_receipt: false, has_native_receipt: true, has_commit_proof: true, has_confirmation: true,
  }, [task], actorId), /OWNER_COMMAND_STATE_UNSAFE/u);
  assert.throws(() => assertAllowedAddition('ai', 'learning_operator_tasks', {
    id: task, task_id: null, owner_id: actorId, request_id: syntheticRequestId, state: 'CANCELLED', pending_ai_request_id: 'aaaaaaaa-aaaa-8aaa-8aaa-aaaaaaaaaaaa',
    current_operation_id: null, has_worker_slot: false, has_pending_owner_prepare: false,
    has_grant: false, has_grant_fence: false, has_receipt: false, has_plan: false, has_native_receipt: false,
    has_commit_proof: false, has_confirmation: false,
  }, [task], actorId), /TASK_ACTIVE_LOCATOR_PRESENT/u);
  const safeNoEffects = { hasGrant: false, hasGrantFence: false, hasReceipt: false, hasPlan: false,
    hasNativeReceipt: false, hasCommitProof: false, hasConfirmation: false };
  const partialProof = {
    task: { id: task, ownerId: actorId, status: 'PARTIAL', outcomeReason: 'UNAVAILABLE',
      pendingAiRequestId: 'aaaaaaaa-aaaa-8aaa-8aaa-aaaaaaaaaaaa', hasWorkerSlot: false,
      currentOperationId: null, hasPendingOwnerPrepare: false },
    providerRequestRows: 0, providerAttemptRows: 0, operatorUsageRows: 0,
    operations: [{ id: 'terminal-operation', ownerId: actorId, state: 'REJECTED', ...safeNoEffects }],
    owner: { fence: { ownerId: actorId, state: 'CANCELLED', currentOperationId: null, hasWriterPermit: false },
      commands: [{ operationId: 'terminal-operation', ownerId: actorId, state: 'REVOKED', ...safeNoEffects }], writerPermitRequestRows: 0 },
  };
  assert.doesNotThrow(() => assertSyntheticPartialCleanupProof(partialProof, actorId, { requireOwnerCancelled: true }));
  assert.throws(() => assertSyntheticPartialCleanupProof({ ...partialProof, providerRequestRows: 1 }, actorId,
    { requireOwnerCancelled: true }), /PARTIAL_CLEANUP_PROVIDER_REQUEST_PRESENT/u);
  assert.throws(() => assertSyntheticPartialCleanupProof({ ...partialProof,
    owner: { ...partialProof.owner, commands: [{ operationId: 'terminal-operation', ownerId: actorId, state: 'PREPARED', ...safeNoEffects }] } }, actorId,
  { requireOwnerCancelled: true }), /PARTIAL_CLEANUP_OWNER_COMMAND_NOT_REVOKED/u);
  const pendingId = partialProof.task.pendingAiRequestId;
  const partialAiRows = {
    learning_operator_tasks: [{ id: task, owner_id: actorId, request_id: syntheticRequestId, state: 'PARTIAL', outcome_reason: 'UNAVAILABLE',
      pending_ai_request_id: pendingId, current_operation_id: null, has_pending_owner_prepare: false, has_worker_slot: false,
      ...safeNoEffects }],
    ai_agent_job_outbox: [{ id: 'job-row', job_target_id: task, job_kind: 'RUN_OPERATOR', state: 'COMPLETE', owner_id: null, ...safeNoEffects }],
    learning_operator_operations: [{ id: 'old-operation', task_id: task, owner_id: actorId, state: 'REJECTED', ...safeNoEffects }],
    ai_provider_requests: [], ai_provider_attempts: [], learning_operator_usage_attempts: [],
  };
  const partialLearningRows = {
    agent_owner_task_fences: [{ task_id: task, owner_id: actorId, state: 'CANCELLED', current_operation_id: null,
      has_writer_permit: false }],
    agent_owner_commands: [{ id: 'old-command', task_id: task, owner_id: actorId, operation_id: 'old-operation', state: 'REVOKED', ...safeNoEffects }],
    agent_owner_writer_permit_requests: [],
  };
  assert.doesNotThrow(() => assertCurrentTargets({ __rows: partialAiRows }, { __rows: partialLearningRows }, [task], actorId));
  assert.throws(() => assertCurrentTargets({ __rows: { ...partialAiRows,
    ai_provider_requests: [{ id: 'central-row', caller_service: 'ai-service', request_id: pendingId }] } },
  { __rows: partialLearningRows }, [task], actorId), /PARTIAL_CLEANUP_PROVIDER_REQUEST_PRESENT/u);
  const traceId = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
  assert.deepEqual(parseSafeLearningDiagnostic(JSON.stringify({ trace_id: traceId, code: 'OWNER_TASK_CONFLICT', message: 'sensitive text' })),
    { code: 'OWNER_TASK_CONFLICT', traceId });
  assert.deepEqual(parseSafeLearningDiagnostic(JSON.stringify({ traceId, message: 'sensitive text' })), { traceId });
  assert.deepEqual(parseSafeLearningDiagnostic(JSON.stringify({ pathKind: 'OPERATOR_CONTROL_CONTEXT', requestId: syntheticRequestId,
    taskId: task, code: 'OWNER_TASK_CONFLICT', message: 'sensitive text' })),
  { phase: 'OPERATOR_CONTROL_CONTEXT', code: 'OWNER_TASK_CONFLICT', requestId: syntheticRequestId, taskId: task });
  assert.equal(parseSafeLearningDiagnostic('x'.repeat(8_193)), undefined);
  const savedDiagnostics = learningDiagnostics.splice(0);
  for (let index = 0; index < 20; index++) recordLearningDiagnostic(JSON.stringify({ traceId, code: `SAFE_CODE_${index}` }));
  assert.equal(learningDiagnostics.length, 12);
  assert.equal(diagnosticsForFailure(traceId).length, 4);
  assert.equal(taskIdFromEndpoint(`tasks/${task}`), task);
  const ownerDiagnostic = { phase: 'OWNER_INVALIDATE', code: 'OWNER_TASK_CONFLICT', requestId: syntheticRequestId, taskId: task };
  assert(diagnosticMatchesFailure(ownerDiagnostic, undefined, task));
  assert(!diagnosticMatchesFailure(ownerDiagnostic, undefined, deriveAgentTaskId(actorId, 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa')));
  learningDiagnostics.push(ownerDiagnostic, { ...ownerDiagnostic, taskId: deriveAgentTaskId(actorId, 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa') });
  assert.deepEqual(diagnosticsForFailure(undefined, task), [ownerDiagnostic]);
  learningDiagnostics.splice(0, learningDiagnostics.length, ...savedDiagnostics);
  const gracefulSignals = [];
  const gracefulChild = new EventEmitter();
  gracefulChild.exitCode = null; gracefulChild.signalCode = null;
  gracefulChild.kill = signal => { gracefulSignals.push(signal); queueMicrotask(() => {
    gracefulChild.signalCode = signal; gracefulChild.emit('exit', null, signal); gracefulChild.emit('close', null, signal);
  }); return true; };
  const gracefulStop = await stopOwnedChild(gracefulChild, { termTimeoutMs: 20, killTimeoutMs: 20 });
  assert.deepEqual(gracefulSignals, ['SIGTERM']);
  assert.deepEqual(gracefulStop, { exited: true, forced: false, gracefulRequested: false, exitCode: null, signalCode: 'SIGTERM',
    closeObserved: true, closeCode: null, closeSignal: 'SIGTERM' });
  const pipeChild = new EventEmitter();
  pipeChild.exitCode = null; pipeChild.signalCode = null;
  const pipeSignals = []; let stopPipeMessage = '';
  pipeChild.kill = signal => { pipeSignals.push(signal); return true; };
  const pipeStop = await stopOwnedChild(pipeChild, { termTimeoutMs: 20, killTimeoutMs: 20, requestStop: () => {
    stopPipeMessage = 'STOP\n'; queueMicrotask(() => { pipeChild.exitCode = 0; pipeChild.emit('exit', 0, null); pipeChild.emit('close', 0, null); });
  } });
  assert.equal(stopPipeMessage, 'STOP\n'); assert.deepEqual(pipeSignals, []);
  assert.equal(pipeStop.gracefulRequested, true); assert.equal(pipeStop.forced, false);
  assert.equal(pipeStop.exitCode, 0); assert.equal(pipeStop.closeObserved, true);
  const forcedSignals = [];
  const forcedChild = new EventEmitter();
  forcedChild.exitCode = null; forcedChild.signalCode = null;
  forcedChild.kill = signal => {
    forcedSignals.push(signal);
    if (signal === 'SIGKILL') queueMicrotask(() => { forcedChild.signalCode = signal; forcedChild.emit('exit', null, signal); forcedChild.emit('close', null, signal); });
    return true;
  };
  const forcedStop = await stopOwnedChild(forcedChild, { termTimeoutMs: 0, killTimeoutMs: 20 });
  assert.deepEqual(forcedSignals, ['SIGTERM', 'SIGKILL']);
  assert.equal(forcedStop.forced, true); assert.equal(forcedStop.exited, true);
  const stuckSignals = [];
  const stuckChild = new EventEmitter();
  stuckChild.exitCode = null; stuckChild.signalCode = null;
  stuckChild.kill = signal => { stuckSignals.push(signal); return true; };
  await assert.rejects(stopOwnedChild(stuckChild, { termTimeoutMs: 0, killTimeoutMs: 0 }), error => error.message === 'OWNED_CHILD_STOP_FAILED'
    && error.forced === true);
  assert.deepEqual(stuckSignals, ['SIGTERM', 'SIGKILL']);
  const gracefulProof = { gracefulRequested: true, forced: false, exitCode: 0, signalCode: null,
    closeObserved: true, closeCode: 0, closeSignal: null };
  const drainedProof = { reason: 'STOP_PIPE', drained: true };
  assert.equal(hasGracefulLearningStopProof(gracefulProof, drainedProof), true);
  assert.equal(hasGracefulLearningStopProof({ ...gracefulProof, gracefulRequested: false }, drainedProof), false);
  assert.equal(hasGracefulLearningStopProof({ ...gracefulProof, forced: true }, drainedProof), false);
  assert.equal(hasGracefulLearningStopProof({ ...gracefulProof, exitCode: 1 }, drainedProof), false);
  assert.equal(hasGracefulLearningStopProof({ ...gracefulProof, closeObserved: false }, drainedProof), false);
  assert.equal(hasGracefulLearningStopProof(gracefulProof, { reason: 'STOP_PIPE', drained: false }), false);
  assert.equal(hasGracefulLearningStopProof(gracefulProof, undefined), false);
  assert.deepEqual(mergeStopArtifact({ event: 'STOP', code: 'PROBE_FAILED' }, {
    event: 'STOP', teardownFailure: { code: 'LEARNING_CHILD_STOP_FAILED' },
  }), { event: 'STOP', code: 'PROBE_FAILED', teardownFailure: { code: 'LEARNING_CHILD_STOP_FAILED' } });
}

async function reconcileOnly({ baselinePath, taskIds }) {
  const historical = Object.fromEntries(['ai', 'learning'].map(owner => [owner, readHistoricalSnapshot(owner)]));
  const baseline = JSON.parse(fs.readFileSync(baselinePath, 'utf8'));
  assert(baseline && baseline.ai && baseline.learning, 'RECONCILE_BASELINE_INVALID');
  snapshotTables(baseline.ai, 'BASELINE:ai'); snapshotTables(baseline.learning, 'BASELINE:learning');
  for (const owner of ['ai', 'learning']) await verifyDevelopmentTarget(resolveDevelopmentTarget(owner));
  const final = { ai: await hashes('ai'), learning: await hashes('learning') };
  const delta = reconcileSnapshots(baseline, final, historical, taskIds);
  process.stdout.write(`${JSON.stringify({ probe: 'CP4_DRAFT', event: 'RECONCILE_ONLY_PASS', baseline: path.relative(root, baselinePath),
    taskIds, addedRows: delta, historicalHashesPreserved: true, providerAndNativeTablesUnchanged: true })}\n`);
}

let cookie = '', runtime, learning, passEvent, learningStoppedProof;
const owned = [];
async function api(endpoint, body, expectedActor = actorId) {
  const response = await fetch(`http://localhost:3000/api/learning-operator/${endpoint}`, {
    method: body === undefined ? 'GET' : 'POST', signal: AbortSignal.timeout(45_000),
    headers: { Cookie: cookie, Origin: 'http://localhost:3000', 'Content-Type': 'application/json', 'x-expected-user-id': expectedActor },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  const data = await response.json();
  const responseTraceId = safeDiagnosticTrace(data.trace_id) ?? safeDiagnosticTrace(data.traceId);
  emit({ event: 'HTTP', endpoint, http: response.status, ...(responseTraceId ? { traceId: responseTraceId } : {}) });
  if (!response.ok) {
    const diagnosticTraceId = responseTraceId;
    const diagnosticTaskId = taskIdFromEndpoint(endpoint);
    recordFailedApi(diagnosticTraceId, diagnosticTaskId);
    const envelopeError = data.error && typeof data.error === 'object' && !Array.isArray(data.error) ? data.error : {};
    const envelopeErr = data.err && typeof data.err === 'object' && !Array.isArray(data.err) ? data.err : {};
    const responseCode = safeDiagnosticCode(data.errorCode) ?? safeDiagnosticCode(data.error_code)
      ?? safeDiagnosticCode(envelopeError.code) ?? safeDiagnosticCode(envelopeErr.code) ?? safeDiagnosticCode(data.reason);
    emit({ event: 'HTTP_FAILURE_DIAGNOSTIC', endpoint, http: response.status,
      ...(diagnosticTraceId ? { traceId: diagnosticTraceId } : {}), ...(responseCode ? { responseCode } : {}),
      learningDiagnostics: diagnosticsForFailure(diagnosticTraceId, diagnosticTaskId) });
  }
  return { http: response.status, data: data.data };
}
async function stopLearning() {
  return stopOwnedChild(learning, { requestStop: () => {
    if (!learning.stdin?.writable) throw new Error('LEARNING_STOP_PIPE_UNAVAILABLE');
    return new Promise((resolve, reject) => learning.stdin.write('STOP\n', error => error ? reject(error) : resolve()));
  } });
}
if (selfCheckOnly) {
  await selfCheck();
  process.stdout.write('{"probe":"CP4_DRAFT","event":"SELF_CHECK_PASS"}\n');
} else if (reconcileOptions) {
  await reconcileOnly(reconcileOptions);
} else {
try {
 probe: {
  assert.equal(process.env.NODE_ENV, 'development');
  const verifiedAiTarget = resolveDevelopmentTarget('ai');
  for (const owner of ['ai', 'learning', 'auth', 'course']) await verifyDevelopmentTarget(owner === 'ai'
    ? verifiedAiTarget : resolveDevelopmentTarget(owner));
  const baseline = { ai: await hashes('ai'), learning: await hashes('learning') };
  const historical = Object.fromEntries(['ai', 'learning'].map(owner => [owner, readHistoricalSnapshot(owner)]));
  for (const owner of ['ai', 'learning']) assertSnapshotPreserves(owner, historical[owner], baseline[owner], 'BASELINE');
  const artifactDirectory = path.join(root, '.tmp/agent1-cp4');
  fs.mkdirSync(artifactDirectory, { recursive: true });
  fs.writeFileSync(path.join(artifactDirectory, `${runId}-baseline.json`), JSON.stringify({
    ai: snapshotHashArrays(baseline.ai), learning: snapshotHashArrays(baseline.learning),
  }));
  loadLocalEnv();
  process.env.DATABASE_URL_AI = verifiedAiTarget.connectionString;
  process.env.AI_PROCESS_ROLE = 'api'; process.env.AI_QUALIFICATION_MODE = 'CHECK';
  process.env.NEXEDU_OPERATOR_ALLOW_APPLY = 'false';
  configureAiRuntimeEnvironment();
  const { loadAiPolicy } = await import('../dist/agent-core/policies/ai-policy.js');
  const policy = loadAiPolicy(process.env).operator;
  assert(policy.enabled && policy.providerEnabled && policy.provider, 'CURRENT_OPERATOR_POLICY_REQUIRED');
  const manifest = { version: 1, runId, actorId, mode: 'CHECK', scope: 'OPERATOR_ONLY', draftOnlyIntegration: true,
    operatorDialogue: { replies: [{ requestId: replyId, answer }],
      ...(scenario === 'changed-goal' ? { changedGoal: { requestId: changeId, text: changedGoal } } : {}) },
    draftCancel: { requestId: cancelId }, resources: { taskId },
    requestIds: { operator: requestId, conversationCreate: randomUUID(), companion: [randomUUID(), randomUUID()] },
    admissions: { operator: { requestId, kind: 'GOAL_TO_SKILLS', goal,
      consent: { accepted: true, termsVersion: policy.provider.termsVersion, profileVersion: policy.profileVersion } } },
    limits: { maxPhysicalCalls: 12, maxOperatorCalls: 6, maxOperatorTools: 8, maxCompanionGenerationsPerTurn: 1 } };
  process.env.NEXEDU_AI_QUALIFICATION_MANIFEST_JSON = JSON.stringify(manifest);
  const target = resolveDevelopmentTarget('learning');
  learning = spawn(process.execPath, ['scripts/agent-mvp-preflight-api.mjs'], {
    cwd: path.join(root, 'services/learning-service'), windowsHide: true,
    env: targetEnvironment(target, { ...launcherEnv, AI_QUALIFICATION_MODE: 'CHECK',
      NEXEDU_AI_QUALIFICATION_MANIFEST_JSON: JSON.stringify(manifest), NEXEDU_OPERATOR_ALLOW_APPLY: 'false' }),
    stdio: ['pipe', 'pipe', 'pipe'],
  });
  observeChildClose(learning);
  // Logs may contain protected diagnostics; keep them in memory, never relay raw text.
  let learningReady = false;
  let learningStdoutBuffer = '';
  const readLearningStdoutLine = line => {
    if (line.length > 8_192) return;
    let value;
    try { value = JSON.parse(line); } catch { return; }
    if (!value || typeof value !== 'object' || Array.isArray(value)) return;
    if (value.event === 'MVP_PREFLIGHT_LEARNING_READY') learningReady = true;
    if (value.event === 'MVP_PREFLIGHT_LEARNING_STOPPED') {
      learningStoppedProof = { reason: value.reason === 'STOP_PIPE' ? value.reason : undefined, drained: value.drained === true };
    }
  };
  const flushLearningStdout = () => {
    if (learningStdoutBuffer) readLearningStdoutLine(learningStdoutBuffer.trim());
    learningStdoutBuffer = '';
  };
  learning.stdout.on('data', data => {
    learningStdoutBuffer = `${learningStdoutBuffer}${data.toString('utf8')}`.slice(-32_768);
    let newline = learningStdoutBuffer.indexOf('\n');
    while (newline >= 0) {
      readLearningStdoutLine(learningStdoutBuffer.slice(0, newline).trim());
      learningStdoutBuffer = learningStdoutBuffer.slice(newline + 1);
      newline = learningStdoutBuffer.indexOf('\n');
    }
  });
  learning.stdout.on('close', flushLearningStdout);
  let learningDiagnosticBuffer = '';
  learning.stderr.on('data', data => {
    learningDiagnosticBuffer = `${learningDiagnosticBuffer}${data.toString('utf8')}`.slice(-32_768);
    let newline = learningDiagnosticBuffer.indexOf('\n');
    while (newline >= 0) {
      recordLearningDiagnostic(learningDiagnosticBuffer.slice(0, newline).trim());
      learningDiagnosticBuffer = learningDiagnosticBuffer.slice(newline + 1);
      newline = learningDiagnosticBuffer.indexOf('\n');
    }
  });
  for (let i = 0; i < 100 && !learningReady && learning.exitCode === null; i++) await pause(300);
  assert(learningReady, 'LEARNING_START_FAILED');
  const { resolveAiServiceConfig } = await import('../dist/config.js');
  const { createAiHttpRuntime } = await import('../dist/http-runtime.js');
  const { AiDecisionProvider, deriveOperatorCapabilityRequestId } = await import('../dist/learning-operator/providers/ai-decision.provider.js');
  const { PrismaService } = await import('../dist/infrastructure/prisma/prisma.service.js');
  const { OperatorTaskService } = await import('../dist/learning-operator/operator-task.service.js');
  const { OperatorRunnerService } = await import('../dist/learning-operator/operator-runner.service.js');
  const { CompanionService } = await import('../dist/learning-companion/companion.service.js');
  const { BackgroundJobWorkerService } = await import('../dist/learning-operator/jobs/background-job-worker.service.js');
  const { GeminiProviderTransport } = await import('../dist/infrastructure/llm/gemini-transport.js');
  runtime = await createAiHttpRuntime(resolveAiServiceConfig(), false);
  const app = runtime.app, db = app.get(PrismaService, { strict: false });
  const prismaTarget = await assertPrismaAiTarget(db, verifiedAiTarget);
  emit({ event: 'AI_DATABASE_TARGET_VERIFIED', ...prismaTarget });
  const { getPublicRoadmapPage, getPublicRoadmapDetailPage, getPublicRoadmapCatalog } = await import('../dist/learning-companion/course-roadmap.source.js');
  if (scenario === 'ssrc') {
    const catalog = await getPublicRoadmapCatalog();
    for (const id of ['roadmap.sql', 'roadmap.python', 'roadmap.graphql']) {
      assert(catalog.dataset.roadmaps.some(row => row.id === id && row.kind === 'SKILL_BASED'
        && ['PREVIEW', 'SUPPORTED'].includes(row.status) && row.placements.length > 0), 'SSRC_PUBLIC_FIXTURE_UNAVAILABLE');
    }
    emit({ event: 'SSRC_PUBLIC_FIXTURES_AVAILABLE', candidateIds: ['roadmap.sql', 'roadmap.python', 'roadmap.graphql'] });
  }
  const publicPage = await getPublicRoadmapPage({ query: 'JavaScript', kind: 'SKILL_BASED', limit: 10 });
  assert.equal(publicPage.status, 'OK'); assert.equal(publicPage.provenance.owner, 'COURSE');
  const publicSkill = publicPage.data.find(row => row.id === 'roadmap.javascript'); assert(publicSkill);
  const publicDetail = await getPublicRoadmapDetailPage(publicSkill.id, { limit: 10 });
  assert.equal(publicDetail.status, 'OK'); assert(publicDetail.data.length);
  emit({ event: 'COMPANION_PUBLIC_SOURCE_READ', roadmapId: publicSkill.id, placements: publicDetail.data.length,
    proof: 'real signed Course source boundary, no Companion generation' });
  const provider = app.get(AiDecisionProvider, { strict: false });
  const { AiProviderRegistry } = await import('../dist/infrastructure/llm/provider-registry.js');
  const registry = app.get(AiProviderRegistry, { strict: false });
  const tasks = app.get(OperatorTaskService, { strict: false });
  const updateLease = tasks.updateLease.bind(tasks);
  tasks.updateLease = async (lease, data, ...options) => {
    try { return await updateLease(lease, data, ...options); }
    catch (error) {
      emit({ event: 'CHECKPOINT_FAILED', fields: Object.keys(data),
        code: typeof error.code === 'string' && /^[A-Z0-9_]{2,50}$/.test(error.code) ? error.code : 'UNAVAILABLE' });
      throw error;
    }
  };
  const transport = app.get(GeminiProviderTransport, { strict: false });
  let physicalCalls = 0, decisions = 0, selected = 'roadmap.sql', step = 0;
  transport.countTokens = transport.generate = async () => { physicalCalls++; throw new Error('CP4_PROVIDER_FORBIDDEN'); };
  provider.getUsageProjection = async () => undefined;
  // Synthetic decisions have no central requests; never manufacture settled accounting rows.
  tasks.recordCapabilityRequest = async (lease, id, status) => {
    assert.equal(lease.taskId, taskId); assert.match(id, /^[0-9a-f-]{36}$/);
    assert(['PENDING', 'SETTLED'].includes(status));
  };
  provider.decide = async (input, signal) => {
   try {
    assert.equal(input.taskId, taskId); assert.equal(input.actorId, actorId); decisions++;
    emit({ event: 'SYNTHETIC_DECISION', ordinal: decisions, step, aborted: signal?.aborted === true });
    assert(decisions <= 2, 'MVP_SINGLE_DECISION_PER_GOAL');
    if (scenario === 'ssrc') {
      assert.equal(input.requestId, deriveOperatorCapabilityRequestId(taskId, decisions), 'SSRC_DECISION_IDENTITY_CHANGED');
      const request = await provider.buildCapabilityRequest(input);
      const profile = registry.getCapabilityProfile('operator-decision');
      const prepared = registry.prepare(request, profile);
      emit({ event: 'SSRC_PROVIDER_PROJECTION', ordinal: decisions, ...assertSsrcBodies(input, prepared),
        requestId: input.requestId, physicalCalls, model: profile.model, profileVersion: profile.profileVersion,
        policyVersion: profile.policyVersion, maxInputTokens: profile.maxInputTokens, maxOutputTokens: profile.maxOutputTokens });
      if (decisions === 1) return { decision: { kind: 'ask', question: 'Bạn muốn ưu tiên Skill nào trong ba lựa chọn này?' },
        usage: { inputTokens: 0, outputTokens: 0 }, providerStatus: 'SYNTHETIC_CP4' };
      assert(input.checkpoint.conversation.some(message => message.answer === answer), 'CLARIFICATION_NOT_PERSISTED');
    }
    let decision;
    {
      if (scenario === 'clarification') assert(input.checkpoint.conversation.some(message => message.answer === answer), 'CLARIFICATION_NOT_PERSISTED');
      assert(input.checkpoint.observations.some(row => row.name === 'search_skills'), 'MVP_CATALOG_NOT_PRELOADED');
      decision = { kind: 'tool', name: 'preview_skills', args: { roadmapIds: [selected] } };
    }
    return { decision, usage: { inputTokens: 0, outputTokens: 0 }, providerStatus: 'SYNTHETIC_CP4' };
   } catch (error) {
     emit({ event: 'SYNTHETIC_DECISION_FAILED', ordinal: decisions, step, aborted: signal?.aborted === true,
       code: typeof error.code === 'string' && /^[A-Z0-9_]{2,50}$/.test(error.code) ? error.code : 'UNAVAILABLE' });
     throw error;
   }
  };
  await runtime.listen();
  const { cachePing } = await import('@lms/cache');
  assert(await cachePing(), 'REAL_REDIS_REQUIRED');
  const authReady = await fetch('http://localhost:3001/readyz', { signal: AbortSignal.timeout(15_000) });
  assert(authReady.ok, 'AUTH_READINESS_REQUIRED');
  const page = await fetch('http://localhost:3000/login'); assert(page.ok);
  const actions = JSON.parse(fs.readFileSync(path.join(root, 'apps/web-client/.next/dev/server/server-reference-manifest.json'), 'utf8'));
  const action = Object.entries(actions.node).find(([, value]) => value.exportedName === 'loginAction')?.[0]; assert(action);
  const login = await fetch('http://localhost:3000/login', { method: 'POST', signal: AbortSignal.timeout(60_000),
    headers: { Origin: 'http://localhost:3000', 'Next-Action': action, 'Content-Type': 'application/json' },
    body: JSON.stringify([{ email: local.E2E_STUDENT_FREE_EMAIL, password: local.E2E_PASSWORD }]) });
  assert(login.ok && (await login.text()).includes('"success":true'), 'CANONICAL_LOGIN_FAILED');
  cookie = login.headers.getSetCookie().map(value => value.split(';', 1)[0]).join('; '); assert(cookie);
  if (process.env.CP4_CANCEL_REQUEST_ID) {
    assert.equal(taskId, process.env.CP4_CANCEL_TASK_ID, 'EXACT_TEST_FIXTURE_REQUIRED');
    const existing = await db.learningOperatorTask.findUniqueOrThrow({ where: { id: taskId } });
    assert.equal(existing.ownerId, actorId); assert.equal(existing.requestId, requestId);
    assert.equal(existing.taskRevision, Number(process.env.CP4_CANCEL_EXPECTED_REVISION));
    assert(['QUEUED', 'WAITING_INPUT', 'WAITING_CONFIRMATION', 'PARTIAL'].includes(existing.status) && existing.workerSlot === null);
    assert(!existing.checkpoint?.pendingOwnerPrepare);
    let partialCleanupProof;
    if (existing.checkpoint?.pendingAiRequestId) {
      partialCleanupProof = await readSyntheticPartialCleanupProof(db, taskId, actorId);
      assert.equal(partialCleanupProof.task.requestId, requestId);
      assert.equal(partialCleanupProof.task.revision, existing.taskRevision);
      assert.equal(partialCleanupProof.task.pendingAiRequestId, existing.checkpoint.pendingAiRequestId);
    }
    if (existing.currentOperationId) {
      const operation = await db.learningOperatorOperation.findUniqueOrThrow({ where: { id: existing.currentOperationId } });
      assert.equal(operation.taskId, taskId); assert.equal(operation.status, 'DRAFT');
      assert(operation.grantAt === null && operation.receiptKey === null && operation.planId === null);
      const ownerTarget = resolveDevelopmentTarget('learning'); await verifyDevelopmentTarget(ownerTarget);
      const ownerDb = new pg.Client({ connectionString: ownerTarget.connectionString }); await ownerDb.connect();
      try {
        await ownerDb.query('BEGIN READ ONLY');
        const commands = (await ownerDb.query('SELECT state, grant_at, confirmation_request_id, native_receipt_ref FROM agent_owner_commands WHERE task_id=$1 AND owner_id=$2 AND operation_id=$3',
          [taskId, actorId, operation.id])).rows;
        assert.equal(commands.length, 1);
        assert(commands.every(command => command.state === 'PREPARED' && command.grant_at === null
          && command.confirmation_request_id === null && command.native_receipt_ref === null));
        await ownerDb.query('ROLLBACK');
      } finally { await ownerDb.end(); }
    }
    assert.equal(await db.learningOperatorUsageAttempt.count({ where: { taskId } }), 0);
    const beforeCancel = await api(`tasks/${taskId}`); assert.equal(beforeCancel.http, 200);
    if (existing.status === 'PARTIAL') {
      assert(partialCleanupProof, 'PARTIAL_CLEANUP_PROOF_REQUIRED');
      if (partialCleanupProof.owner.fence.state !== 'CANCELLED') {
        const cancelled = await api(`tasks/${taskId}/cancel`, { requestId: cancelId, expectedTaskRevision: existing.taskRevision });
        assert([200, 202].includes(cancelled.http), 'PARTIAL_CLEANUP_CANCEL_REJECTED');
      }
      const finalProof = await readSyntheticPartialCleanupProof(db, taskId, actorId);
      assertSyntheticPartialCleanupProof(finalProof, actorId, { requireOwnerCancelled: true });
      assert.equal(finalProof.task.status, 'PARTIAL');
      assert.equal(finalProof.task.revision, partialCleanupProof.task.revision);
      assert.equal(finalProof.task.pendingAiRequestId, partialCleanupProof.task.pendingAiRequestId);
      const finalRead = await api(`tasks/${taskId}`);
      assert.equal(finalRead.http, 200); assert.equal(finalRead.data.status, 'PARTIAL');
      assert.equal(finalRead.data.revision, beforeCancel.data.revision);
      emit({ event: 'SAFE_TERMINAL_PARTIAL_CLEANUP', taskStatus: 'PARTIAL', revision: finalRead.data.revision,
        pendingProviderLocatorRetained: true, ownerFenceCancelled: true, ownerCommandsRevoked: true,
        providerRequests: 0, providerAttempts: 0, usageAttempts: 0, functionalPass: false });
      break probe;
    }
    if (process.argv.includes('--verify-changed-goal')) {
      assert.equal(beforeCancel.data.status, 'WAITING_CONFIRMATION');
      assert.deepEqual(beforeCancel.data.proposal.skillRoadmapIds, ['roadmap.javascript']);
      assert(beforeCancel.data.messages.some(message => message.role === 'user' && message.text === changedGoal));
      const operations = await db.learningOperatorOperation.findMany({ where: { taskId } });
      assert.equal(operations.length, 2);
      assert.equal(operations.filter(operation => operation.status === 'REJECTED').length, 1);
      assert.equal(operations.filter(operation => operation.status === 'DRAFT').length, 1);
      assert(operations.every(operation => operation.grantAt === null && operation.receiptKey === null && operation.planId === null));
      await checkpoint('EXACT_CHANGED_DRAFT_READBACK', { revision: existing.taskRevision, operationId: existing.currentOperationId });
      const proposal = beforeCancel.data.proposal;
      const denied = await api(`tasks/${taskId}/confirm`, { requestId: randomUUID(), expectedTaskRevision: existing.taskRevision,
        operationId: proposal.operationId, proposalRevision: proposal.revision, recipeHash: proposal.recipeHash, effectiveHash: proposal.effectiveHash });
      assert.equal(denied.http, 403);
    }
    const cancelled = await api(`tasks/${taskId}/cancel`, { requestId: cancelId, expectedTaskRevision: existing.taskRevision });
    assert([200, 202].includes(cancelled.http)); assert.equal((await api(`tasks/${taskId}`)).data.status, 'CANCELLED');
    emit({ event: 'EXACT_TEST_FIXTURE_CANCELLED', physicalCalls }); break probe;
  }
  const admitted = await api('tasks', manifest.admissions.operator); assert.equal(admitted.http, 202); owned.push(taskId);
  const worker = new BackgroundJobWorkerService(db, tasks,
    app.get(CompanionService, { strict: false }), app.get(OperatorRunnerService, { strict: false }), undefined, undefined, 'api');
  const competingWorker = new BackgroundJobWorkerService(db, tasks,
    app.get(CompanionService, { strict: false }), app.get(OperatorRunnerService, { strict: false }), undefined, undefined, 'api');
  async function execute() {
    const task = await db.learningOperatorTask.findUniqueOrThrow({ where: { id: taskId } });
    const row = await db.aiAgentJobOutbox.findUniqueOrThrow({ where: { dedupeKey: `v2:RUN_OPERATOR:${taskId}:${task.backgroundRevision}` } });
    const encoded = JSON.stringify({ event_id: `${row.id}:${row.deliveryRevision}`, event_type: 'ai.background.jobs.v2',
      timestamp: new Date().toISOString(), trace_id: runId, data: row.job });
    const source = { topic: 'ai.background.jobs.v2', partition: 0, offset: '0' };
    assert.deepEqual(await Promise.all([worker.handle(encoded, source), competingWorker.handle(encoded, source)]), ['ACK', 'ACK']);
    assert.equal(await worker.handle(encoded, { topic: 'ai.background.jobs.v2', partition: 0, offset: '0' }), 'ACK');
  }
  await execute();
  let read = await api(`tasks/${taskId}`); assert.equal(read.http, 200);
  if (scenario === 'clarification' || scenario === 'ssrc') {
    assert.equal(read.data.status, 'WAITING_INPUT'); await checkpoint('WAITING_INPUT', { revision: read.data.revision });
    const reply = await api(`tasks/${taskId}/input`, { requestId: replyId, expectedTaskRevision: read.data.revision, answer });
    assert([200, 202].includes(reply.http)); await execute(); read = await api(`tasks/${taskId}`);
  }
  assert.equal(read.data.status, 'WAITING_CONFIRMATION'); assert(read.data.proposal.document.placements.length);
  const originalOperation = read.data.proposal.operationId;
  await checkpoint('DRAFT_READY', { revision: read.data.revision, operationId: originalOperation });
  if (scenario === 'changed-goal') {
    const changed = await api(`tasks/${taskId}/messages`, { requestId: changeId, expectedTaskRevision: read.data.revision, text: changedGoal });
    assert([200, 202].includes(changed.http)); selected = 'roadmap.javascript'; step = 0;
    await execute(); read = await api(`tasks/${taskId}`);
    assert.equal(read.data.status, 'WAITING_CONFIRMATION'); assert.notEqual(read.data.proposal.operationId, originalOperation);
    const oldOperation = await db.learningOperatorOperation.findUniqueOrThrow({ where: { id: originalOperation } });
    assert.equal(oldOperation.status, 'REJECTED');
    assert.deepEqual(read.data.proposal.skillRoadmapIds, ['roadmap.javascript']);
    assert(read.data.messages.some(message => message.role === 'user' && message.text === changedGoal));
    const persisted = await api(`tasks/${taskId}`);
    assert.equal(persisted.data.proposal.operationId, read.data.proposal.operationId);
    assert.deepEqual(persisted.data.proposal.skillRoadmapIds, ['roadmap.javascript']);
    await checkpoint('CHANGED_DRAFT_READY', { revision: read.data.revision, operationId: read.data.proposal.operationId });
  }
  const foreign = await api(`tasks/${randomUUID()}`); assert.equal(foreign.http, 403);
  const wrongActor = await api(`tasks/${taskId}`, undefined, 'foreign-cp4-actor'); assert.equal(wrongActor.http, 409);
  const denied = await api(`tasks/${taskId}/confirm`, { requestId: randomUUID(), expectedTaskRevision: read.data.revision,
    operationId: read.data.proposal.operationId, proposalRevision: read.data.proposal.revision,
    recipeHash: read.data.proposal.recipeHash, effectiveHash: read.data.proposal.effectiveHash }); assert.equal(denied.http, 403);
  const cancelled = await api(`tasks/${taskId}/cancel`, { requestId: cancelId, expectedTaskRevision: read.data.revision });
  assert([200, 202].includes(cancelled.http)); assert.equal((await api(`tasks/${taskId}`)).data.status, 'CANCELLED');
  assert.equal(physicalCalls, 0);
  assert.equal(await db.learningOperatorUsageAttempt.count({ where: { taskId } }), 0);
  const final = { ai: await hashes('ai'), learning: await hashes('learning') };
  fs.writeFileSync(path.join(artifactDirectory, `${runId}-final.json`), JSON.stringify({
    ai: snapshotHashArrays(final.ai), learning: snapshotHashArrays(final.learning),
  }));
  const addedRows = reconcileSnapshots(baseline, final, historical, owned);
  emit({ event: 'RECONCILIATION', addedRows, historicalHashesPreserved: true, retainedTaskIds: owned });
  passEvent = { event: 'PASS', syntheticDecisions: decisions, physicalCalls, historicalHashesPreserved: true, retainedTaskIds: owned };
 }
} catch (error) {
  const stop = { event: 'STOP', runId, taskId, requestId, cancellationRequestId: cancelId,
    code: typeof error.code === 'string' && /^[A-Z0-9_]{2,50}$/.test(error.code) ? error.code : 'PROBE_FAILED',
    readback: 'UNAVAILABLE' };
  if (runtime) {
    try {
      const { PrismaService } = await import('../dist/infrastructure/prisma/prisma.service.js');
      const task = await runtime.app.get(PrismaService, { strict: false }).learningOperatorTask.findUnique({
        where: { id: taskId }, select: { status: true, taskRevision: true, currentOperationId: true, checkpoint: true, workerSlot: true },
      });
      Object.assign(stop, { readback: 'VERIFIED', exists: Boolean(task), status: task?.status,
        revision: task?.taskRevision, operationId: task?.currentOperationId,
        pendingOwnerPrepare: Boolean(task?.checkpoint?.pendingOwnerPrepare),
        pendingProviderLocator: Boolean(task?.checkpoint?.pendingAiRequestId), workerSlot: task?.workerSlot });
    } catch { /* Preserve uncertainty; never cancel or clear a locator without proof. */ }
  }
  writeStopArtifact(stop);
  emit(stop);
  throw error;
} finally {
  let teardownFailureCode;
  try { inputs?.close(); } catch { teardownFailureCode = 'INPUT_CLOSE_FAILED'; }
  try { if (runtime) await runtime.close(); } catch { teardownFailureCode ??= 'AI_RUNTIME_CLOSE_FAILED'; }
  let learningStop;
  try { learningStop = await stopLearning(); } catch (error) {
    const closeObservation = learning ? childCloseObservations.get(learning) : undefined;
    learningStop = { forced: error?.forced === true, exited: !learning || childExited(learning),
      gracefulRequested: false, exitCode: learning?.exitCode ?? null, signalCode: learning?.signalCode ?? null,
      closeObserved: closeObservation?.closed === true, closeCode: closeObservation?.code ?? null,
      closeSignal: closeObservation?.signal ?? null, errorCode: safeDiagnosticCode(error?.message) };
    teardownFailureCode ??= 'LEARNING_CHILD_STOP_FAILED';
  }
  if (learning && !hasGracefulLearningStopProof(learningStop, learningStoppedProof)) {
    teardownFailureCode ??= 'LEARNING_GRACEFUL_STOP_UNPROVEN';
  }
  if (teardownFailureCode) {
    const shouldSuppressPass = Boolean(passEvent);
    passEvent = undefined;
    const stop = { event: 'STOP', runId, taskId, code: 'PROBE_TEARDOWN_FAILED',
      teardownFailure: { code: teardownFailureCode, learningChildExited: !learning || childExited(learning),
        learningChildForced: learningStop?.forced ?? null, learningStopRequested: learningStop?.gracefulRequested ?? false,
        learningExitCode: learningStop?.exitCode ?? null, learningSignalCode: learningStop?.signalCode ?? null,
        learningCloseObserved: learningStop?.closeObserved ?? false, learningCloseCode: learningStop?.closeCode ?? null,
        learningCloseSignal: learningStop?.closeSignal ?? null, learningStopErrorCode: learningStop?.errorCode,
        learningStoppedEvent: learningStoppedProof ?? null } };
    writeStopArtifact(stop); emit(stop);
    if (shouldSuppressPass) throw new Error('PROBE_TEARDOWN_FAILED');
  }
}
}
if (passEvent) emit(passEvent);
