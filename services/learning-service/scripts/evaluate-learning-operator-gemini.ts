import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { randomUUID } from 'node:crypto';
import { dirname, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { safeErrorEvidence, safeRow, sha256, taskRecoveryPlan, validateProfileBinding } from './evaluate-learning-operator.js';

export const DIAGNOSTIC_CASE_IDS = ['G-037', 'G-025', 'G-013'] as const;
export const REQUIRED_DIAGNOSTIC_SOURCES = [
  'services/learning-service/src/app.module.ts', 'services/learning-service/src/agent-owner/learning-operator/operator.module.ts',
  'services/learning-service/src/agent-owner/learning-operator/operator.controller.ts', 'services/learning-service/src/agent-owner/learning-operator/operator-task.service.ts',
  'services/learning-service/src/agent-owner/learning-operator/operator-runner.service.ts', 'services/learning-service/src/agent-owner/learning-operator/operator-policy.ts',
  'services/learning-service/src/agent-owner/learning-operator/operator-tools.ts', 'services/learning-service/src/agent-owner/learning-operator/operator-provider.ts',
  'services/learning-service/src/agent-owner/learning-operator/gemini-operator-provider.ts', 'services/learning-service/src/agent-owner/learning-operator/operator-write-boundary.ts',
  'services/learning-service/src/agent-owner/learning-operator/operator-budget.service.ts', 'packages/types/src/index.ts', 'packages/types/src/learning-operator.ts',
  'services/learning-service/scripts/evaluate-learning-operator.ts', 'services/learning-service/scripts/evaluate-learning-operator-gemini.ts',
  'services/learning-service/scripts/learning-operator-gemini-quota.ts',
] as const;
const CASES_SHA256 = '4d46aa75642a12f17cf71b666ed1d7981fe125c28a827f8bf874b37f5fc60169';
const CATALOG_SHA256 = '9c4037b0c7b4281b3a522a619bf087d367c89a30eccf39c6a1f49f0387f456ee';
const CATALOG_CANONICAL_SHA256 = '27eeeb19a27b79fba742beae686ceb871a6ae69f9f5c0a837b9d1ffb71006f27';
const root = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const within = (number: unknown, max: number) => Number.isSafeInteger(number) && Number(number) > 0 && Number(number) <= max;
const atLeast = (number: unknown, min: number) => Number.isSafeInteger(number) && Number(number) >= min;
type DiagRow = { caseId: string; status: string; requestId?: string; taskId?: string; result?: unknown };
type DiagnosticManifest = {
  schemaVersion: 1; evaluationId: string;
  provider: { id: string; model: string; profileVersion: string };
  cases: { path: string; sha256: string };
  catalog: { path: string; sha256: string; canonicalJsonSha256: string };
  approval: { providerCallsAuthorized: boolean; maxTasks: number; caseIds: readonly string[]; allowApply: boolean; paidUsd: number };
  limits: { maxTasks: number; maxDecisions: number; maxTools: number; callMs: number; activeMs: number; outputTokens: number; concurrency: number; maxHttpRequests: number };
  quota: { configPath: string; configSha256: string; proofPath: string; proofSha256: string };
  frozen: { sourceBindings: readonly { path: string; sha256: string }[] };
};

export function validateGeminiDiagnosticManifest(value: any, cases: any[]) {
  const ids = value?.approval?.caseIds;
  if (value?.schemaVersion !== 1 || !value.evaluationId || value.provider?.id !== 'gemini'
    || value.provider.model !== 'gemini-3.1-flash-lite' || typeof value.provider.profileVersion !== 'string' || !value.provider.profileVersion
    || value.approval?.providerCallsAuthorized !== true || value.approval.maxTasks !== 3 || value.approval.allowApply !== false
    || value.approval.paidUsd !== 0 || JSON.stringify(ids) !== JSON.stringify(DIAGNOSTIC_CASE_IDS)
    || value.limits?.maxTasks !== 3 || !within(value.limits.maxDecisions, 8) || !within(value.limits.maxTools, 12)
    || !within(value.limits.callMs, 15_000) || !within(value.limits.activeMs, 120_000) || !within(value.limits.outputTokens, 1024)
    || value.limits.concurrency !== 1 || !within(value.limits.maxHttpRequests, 48)
    || value.cases?.sha256 !== CASES_SHA256 || value.catalog?.sha256 !== CATALOG_SHA256
    || value.catalog?.canonicalJsonSha256 !== CATALOG_CANONICAL_SHA256
    || !value.cases?.path || !insideRoot(value.cases.path) || !value.catalog?.path || !insideRoot(value.catalog.path)
    || !value.quota?.configPath || !/^[a-f0-9]{64}$/u.test(value.quota.configSha256 ?? '')
    || !value.quota?.proofPath || !/^[a-f0-9]{64}$/u.test(value.quota.proofSha256 ?? '')
    || !insideRoot(value.quota.configPath) || !insideRoot(value.quota.proofPath)
    || !Array.isArray(value.frozen?.sourceBindings) || value.frozen.sourceBindings.length === 0
    || value.frozen.sourceBindings.some((binding: any) => !binding?.path || !/^[a-f0-9]{64}$/u.test(binding.sha256 ?? '')
      || !insideRoot(binding.path))
    || new Set(value.frozen.sourceBindings.map((binding: any) => binding.path)).size !== value.frozen.sourceBindings.length
    || REQUIRED_DIAGNOSTIC_SOURCES.some(path => !value.frozen.sourceBindings.some((binding: any) => binding.path === path))) {
    throw new Error('Gemini diagnostic manifest is outside the approved three-case free profile');
  }
  const selected = Array.isArray(cases) ? DIAGNOSTIC_CASE_IDS.map(id => cases.filter(row => row.id === id)) : [];
  if (!Array.isArray(cases) || selected.some(rows => rows.length !== 1 || rows[0]!.stage !== 'GROUNDING' || rows[0]!.split !== 'DEV')) {
    throw new Error('Gemini diagnostic cases differ from the frozen cohort');
  }
  return { caseIds: DIAGNOSTIC_CASE_IDS, provider: 'gemini' as const };
}

export function nextDiagnosticCase(rows: DiagRow[], stopped = false) {
  if (stopped || rows.some(row => ['IN_PROGRESS', 'UNKNOWN', 'HALT', 'CLEANUP_UNKNOWN', 'ERROR'].includes(row.status))) return undefined;
  const byId = new Map(rows.map(row => [row.caseId, row]));
  for (const id of DIAGNOSTIC_CASE_IDS) if (!byId.has(id) || byId.get(id)?.status === 'MISSING') return id;
  return undefined;
}

export function validateQuotaState(state: any, manifest: DiagnosticManifest) {
  const requiredRequests = manifest.limits.maxDecisions * 2;
  if (!state?.ready || state.halted || state.active || !state.armedMatches || !state.armedProcessLive
    || state.configSha256 !== manifest.quota.configSha256 || state.proofSha256 !== manifest.quota.proofSha256
    || state.model !== manifest.provider.model || !atLeast(state.remainingHTTP, requiredRequests)
    || !atLeast(state.remainingGenerations, manifest.limits.maxDecisions)) {
    throw new Error('Current Gemini Free quota proof, armed journal, or per-case headroom is not verified');
  }
  return true;
}

export function quotaProofStatus(proof: { headroomBasis?: string }) {
  return proof.headroomBasis === 'PO_AUTHORIZED_BOUNDED_CEILINGS'
    ? 'FREE_PO_AUTHORIZED_BOUNDED_CEILINGS_REMAINING_UNVERIFIED' : 'FREE_PROOF_CURRENT_AND_HEADROOM_VERIFIED';
}

export function validateDiagnosticCheckpoint(value: any, manifestSha256: string) {
  if (value?.header?.kind !== 'gemini-diagnostic-run' || value.header.schemaVersion !== 1
    || value.header.manifestSha256 !== manifestSha256 || !Array.isArray(value.rows)
    || value.rows.length !== DIAGNOSTIC_CASE_IDS.length
    || JSON.stringify(value.rows.map((row: any) => row.caseId)) !== JSON.stringify(DIAGNOSTIC_CASE_IDS)
    || value.rows.some((row: any) => !['MISSING', 'IN_PROGRESS', 'CAPTURED', 'UNKNOWN', 'HALT', 'CLEANUP_UNKNOWN', 'ERROR'].includes(row.status))
    || value.rows.filter((row: any) => row.status === 'IN_PROGRESS').length > 1) {
    throw new Error('Gemini diagnostic checkpoint does not match its frozen three-case manifest');
  }
  return value;
}

export async function recoverStartedTask(requestId: string, taskId: string | undefined, actions: {
  getByRequestId(requestId: string): Promise<any>; getByTaskId(taskId: string): Promise<any>;
  cancel(taskId: string, revision: number): Promise<unknown>;
}) {
  let latest: any;
  try {
    if (taskId) latest = await actions.getByTaskId(taskId);
    else {
      latest = await actions.getByRequestId(requestId);
      if (typeof latest?.taskId === 'string') {
        const recoveredTaskId: string = latest.taskId;
        taskId = recoveredTaskId;
        latest = await actions.getByTaskId(recoveredTaskId);
      }
    }
  } catch { latest = undefined; }
  if (taskId && latest && taskRecoveryPlan(latest.status, false) === 'CANCEL_AND_VERIFY') {
    try { await actions.cancel(taskId, latest.revision); } catch { /* verify the outcome below */ }
    try { latest = await actions.getByTaskId(taskId); } catch { latest = undefined; }
  }
  return { task: safeRow(latest), recovery: latest?.status === 'CANCELLED' ? 'CANCELLED_VERIFIED_NO_RERUN' : 'UNKNOWN_NO_RERUN' };
}

function insideRoot(path: string) { const rel = relative(root, resolve(root, path)); return !!rel && rel !== '..' && !rel.startsWith(`..${sep}`); }
function args(name: string) { const index = process.argv.indexOf(name); return index < 0 ? undefined : process.argv[index + 1]; }
function has(name: string) { return process.argv.includes(name); }
async function atomic(path: string, value: unknown) {
  await mkdir(dirname(path), { recursive: true });
  const temporary = `${path}.tmp`;
  await writeFile(temporary, `${JSON.stringify(value, null, 2)}\n`);
  await rename(temporary, path);
}
async function persistCheckpoint(path: string, value: any) {
  const lines = [value.header, ...value.rows, ...(value.runStop ? [{ kind: 'run-stop', reason: value.runStop }] : [])];
  const temporary = `${path}.tmp`;
  await mkdir(dirname(path), { recursive: true });
  await writeFile(temporary, `${lines.map(row => JSON.stringify(row)).join('\n')}\n`);
  await rename(temporary, path);
}
async function readCheckpoint(path: string, manifestSha256: string) {
  const lines = (await readFile(path, 'utf8')).split(/\r?\n/u).filter(Boolean).map(line => JSON.parse(line));
  const header = lines.shift(); const stop = lines.find(row => row?.kind === 'run-stop');
  return validateDiagnosticCheckpoint({ header, rows: lines.filter(row => row?.kind !== 'run-stop'), runStop: stop?.reason }, manifestSha256);
}
async function sourceHashes(manifest: DiagnosticManifest) {
  const hashes: Record<string, string> = {};
  for (const binding of manifest.frozen.sourceBindings) {
    if (!insideRoot(binding.path)) throw new Error('Frozen source binding escapes the repository');
    hashes[binding.path] = sha256(await readFile(resolve(root, binding.path)));
    if (hashes[binding.path] !== binding.sha256) throw new Error(`Frozen source binding mismatch: ${binding.path}`);
  }
  return hashes;
}
async function api(base: string, path: string, method = 'GET', token?: string, body?: unknown) {
  const response = await fetch(`${base}${path}`, { method, signal: AbortSignal.timeout(15_000), headers: {
    ...(token ? { authorization: `Bearer ${token}` } : {}), ...(body ? { 'content-type': 'application/json' } : {}),
  }, ...(body ? { body: JSON.stringify(body) } : {}) });
  let payload: any;
  try { payload = await response.json(); } catch { throw new Error(`API ${method} ${path} failed with status ${response.status}`); }
  if (!response.ok || payload.success === false) throw new Error(`API ${method} ${path} failed with status ${response.status}`);
  return payload.data;
}

async function main() {
  const manifestPath = resolve(root, args('--manifest') ?? 'docs/evidence/agent1/gemini-diagnostic/manifest.json');
  const outputDir = resolve(root, args('--output-dir') ?? 'docs/evidence/agent1/gemini-diagnostic');
  const manifestBytes = await readFile(manifestPath); const manifest = JSON.parse(manifestBytes.toString('utf8')) as DiagnosticManifest;
  if (!insideRoot(relative(root, manifestPath)) || !insideRoot(relative(root, outputDir))) throw new Error('Manifest and output must remain inside the repository');
  const casesPath = resolve(root, manifest.cases.path); const casesBytes = await readFile(casesPath);
  const caseFile = JSON.parse(casesBytes.toString('utf8')) as { schemaVersion: number; cases: any[] };
  validateGeminiDiagnosticManifest(manifest, caseFile.cases);
  if (caseFile.schemaVersion !== 1 || sha256(casesBytes) !== manifest.cases.sha256) throw new Error('Frozen original case corpus hash does not match');
  const catalogBytes = await readFile(resolve(root, manifest.catalog.path));
  if (sha256(catalogBytes) !== manifest.catalog.sha256
    || sha256(JSON.stringify(JSON.parse(catalogBytes.toString('utf8')))) !== manifest.catalog.canonicalJsonSha256) throw new Error('Frozen public catalog hash does not match');
  const sourceHashesByPath = await sourceHashes(manifest);
  const manifestSha256 = sha256(manifestBytes); const casesSha256 = sha256(casesBytes); const catalogSha256 = sha256(catalogBytes);
  const freezePath = resolve(outputDir, 'gemini-diagnostic-freeze.json');

  if (has('--freeze')) {
    await atomic(freezePath, { schemaVersion: 1, evaluationId: manifest.evaluationId, manifestSha256, casesSha256, catalogSha256,
      sourceHashes: sourceHashesByPath, quotaConfigSha256: manifest.quota.configSha256, quotaProofSha256: manifest.quota.proofSha256,
      profileVersion: manifest.provider.profileVersion, createdAt: new Date().toISOString() });
    process.stdout.write(`${JSON.stringify({ status: 'FROZEN_STATIC_INPUTS', output: freezePath, caseIds: DIAGNOSTIC_CASE_IDS })}\n`);
    return;
  }
  let freeze: any;
  try { freeze = JSON.parse(await readFile(freezePath, 'utf8')); } catch { freeze = undefined; }
  if (freeze?.manifestSha256 !== manifestSha256 || freeze.casesSha256 !== casesSha256 || freeze.catalogSha256 !== catalogSha256
    || JSON.stringify(freeze.sourceHashes) !== JSON.stringify(sourceHashesByPath) || freeze.profileVersion !== manifest.provider.profileVersion
    || freeze.quotaConfigSha256 !== manifest.quota.configSha256 || freeze.quotaProofSha256 !== manifest.quota.proofSha256) {
    throw new Error('Static Gemini diagnostic freeze is missing or stale');
  }
  if (has('--dry-run')) {
    let proofStatus = 'FREE_PROOF_PENDING';
    try {
      if (process.env.NEXEDU_WP09_GEMINI_QUOTA_CONFIG) throw new Error('Quota guard already configured');
      const quotaBytes = await readFile(resolve(root, manifest.quota.configPath)); const proofBytes = await readFile(resolve(root, manifest.quota.proofPath));
      if (sha256(quotaBytes) !== manifest.quota.configSha256 || sha256(proofBytes) !== manifest.quota.proofSha256) throw new Error('Quota binding stale');
      const quotaModule = await import('./learning-operator-gemini-quota.js');
      quotaModule.validateGeminiQuotaConfig(JSON.parse(quotaBytes.toString('utf8')), proofBytes);
      const proof = JSON.parse(proofBytes.toString('utf8'));
      proofStatus = quotaProofStatus(proof);
    } catch { /* report missing or stale proof without dispatch */ }
    process.stdout.write(`${JSON.stringify({ status: proofStatus === 'FREE_PROOF_PENDING' ? 'NOT_AUTHORIZED' : 'DRY_RUN_READY', proofStatus,
      offline: true, provider: manifest.provider, caseIds: DIAGNOSTIC_CASE_IDS })}\n`);
    return;
  }
  if (!has('--execute') || args('--max-cases') !== '1') throw new Error('Use --freeze, --dry-run, or --execute --max-cases 1');
  if (has('--case-id')) throw new Error('The runner only advances the next missing frozen row');

  {
    const runPath = resolve(outputDir, 'gemini-diagnostic-run.jsonl');
    let checkpoint: any;
    try { checkpoint = await readCheckpoint(runPath, manifestSha256); }
    catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
      checkpoint = { header: { kind: 'gemini-diagnostic-run', schemaVersion: 1, evaluationId: manifest.evaluationId,
        manifestSha256, casesSha256, catalogSha256, profileVersion: manifest.provider.profileVersion, reviewStatus: 'PENDING_INDEPENDENT_TECHNICAL_REVIEW' },
      rows: DIAGNOSTIC_CASE_IDS.map(caseId => ({ caseId, status: 'MISSING', result: null })) };
      await persistCheckpoint(runPath, checkpoint);
    }
    const active = checkpoint.rows.find((row: DiagRow) => row.status === 'IN_PROGRESS');
    if (active) {
      const base = (process.env.NEXEDU_EVALUATION_API_URL ?? process.env.GATEWAY_URL ?? 'http://localhost:8000').replace(/\/$/u, '');
      const token = await login(base);
      let latest: any;
      try {
        latest = active.taskId ? await api(base, `/learning/api/learning-operator/tasks/${active.taskId}`, 'GET', token)
          : active.requestId ? await api(base, `/learning/api/learning-operator/tasks?requestId=${encodeURIComponent(active.requestId)}`, 'GET', token) : undefined;
        if (!active.taskId && typeof latest?.taskId === 'string') {
          active.taskId = latest.taskId; await persistCheckpoint(runPath, checkpoint);
          latest = await api(base, `/learning/api/learning-operator/tasks/${active.taskId}`, 'GET', token);
        }
      }
      catch { latest = undefined; }
      if (latest && taskRecoveryPlan(latest.status, false) === 'CANCEL_AND_VERIFY') {
        try { await api(base, `/learning/api/learning-operator/tasks/${active.taskId}/cancel`, 'POST', token, { requestId: randomUUID(), expectedTaskRevision: latest.revision }); } catch { /* verify below */ }
        try { latest = await api(base, `/learning/api/learning-operator/tasks/${active.taskId}`, 'GET', token); } catch { latest = undefined; }
      }
      active.status = 'UNKNOWN'; active.result = { recovery: latest?.status === 'CANCELLED' ? 'CANCELLED_VERIFIED_NO_RERUN' : 'INTERRUPTED_NO_RERUN', task: safeRow(latest) };
      checkpoint.runStop = 'INTERRUPTED_UNKNOWN_NO_RERUN'; await persistCheckpoint(runPath, checkpoint);
      return;
    }
    const quotaPath = resolve(root, manifest.quota.configPath); const proofPath = resolve(root, manifest.quota.proofPath);
    const quotaBytes = await readFile(quotaPath); const proofBytes = await readFile(proofPath);
    if (sha256(quotaBytes) !== manifest.quota.configSha256 || sha256(proofBytes) !== manifest.quota.proofSha256) throw new Error('Gemini quota config or current Free proof binding is stale');
    if (process.env.NEXEDU_WP09_GEMINI_QUOTA_CONFIG) throw new Error('A Gemini quota guard is already configured in this process');
    const quotaModule = await import('./learning-operator-gemini-quota.js');
    const quotaConfig = JSON.parse(quotaBytes.toString('utf8'));
    quotaModule.validateGeminiQuotaConfig(quotaConfig, proofBytes);
    if (quotaConfig.model !== manifest.provider.model || quotaConfig.maxTasks !== manifest.approval.maxTasks
      || quotaConfig.maxDecisions > manifest.limits.maxTasks * manifest.limits.maxDecisions
      || quotaConfig.maxRequests > manifest.limits.maxHttpRequests || quotaConfig.maxOutputTokens > manifest.limits.outputTokens) {
      throw new Error('Gemini quota guard ceilings exceed the frozen diagnostic limits');
    }
    const next = nextDiagnosticCase(checkpoint.rows, !!checkpoint.runStop);
    if (!next) { process.stdout.write(`${JSON.stringify({ status: 'NO_ELIGIBLE_CASE', runPath })}\n`); return; }
    const item = caseFile.cases.find(row => row.id === next)!;
    const base = (process.env.NEXEDU_EVALUATION_API_URL ?? process.env.GATEWAY_URL ?? 'http://localhost:8000').replace(/\/$/u, '');
    const token = await login(base);
    const capabilities = await api(base, '/learning/api/learning-operator/capabilities', 'GET', token);
    validateProfileBinding(manifest.provider.profileVersion, capabilities.profileVersion);
    if (!capabilities.enabled || capabilities.executionMode !== 'OPERATOR' || capabilities.provider !== 'gemini'
      || capabilities.providerEnabled !== true || capabilities.model !== manifest.provider.model || capabilities.allowApply !== false
      || capabilities.fallback?.automatic || !within(capabilities.bounds?.calls, manifest.limits.maxDecisions)
      || !within(capabilities.bounds?.tools, manifest.limits.maxTools) || !within(capabilities.bounds?.activeMs, manifest.limits.activeMs)) {
      throw new Error('Normal runtime capabilities do not match the frozen Gemini diagnostic profile');
    }
    const currentCatalog = await api(base, '/course/api/public/roadmaps', 'GET', token);
    if (sha256(JSON.stringify(currentCatalog)) !== manifest.catalog.canonicalJsonSha256) throw new Error('Live public catalog differs from its frozen source');
    validateQuotaState(await quotaModule.readGeminiQuotaState(manifest.quota.configPath, root), manifest);
    const row = checkpoint.rows.find((candidate: DiagRow) => candidate.caseId === next)!;
    const requestId = randomUUID(); row.status = 'IN_PROGRESS'; row.requestId = requestId; await persistCheckpoint(runPath, checkpoint);
    let task: any; let taskId: string | undefined;
    try {
      let started: any;
      try {
        started = await api(base, '/learning/api/learning-operator/tasks', 'POST', token, { requestId, kind: 'GOAL_TO_SKILLS', goal: item.prompt,
          consent: { termsVersion: capabilities.termsVersion, profileVersion: capabilities.profileVersion, accepted: true } });
      } catch { started = await api(base, `/learning/api/learning-operator/tasks?requestId=${encodeURIComponent(requestId)}`, 'GET', token); }
      if (typeof started?.taskId !== 'string') throw new Error('Task start did not return an acknowledged task ID');
      taskId = started.taskId; row.taskId = taskId; await persistCheckpoint(runPath, checkpoint);
      task = await api(base, `/learning/api/learning-operator/tasks/${taskId}`, 'GET', token);
      let scriptIndex = 0; const deadline = Date.now() + manifest.limits.activeMs;
      while (!['WAITING_CONFIRMATION', 'COMPLETED', 'PARTIAL', 'FAILED', 'CANCELLED', 'EXPIRED'].includes(task.status) && Date.now() < deadline) {
        if (task.status === 'WAITING_INPUT') {
          const scripted = item.learnerScript[scriptIndex++];
          if (!scripted) break;
          await api(base, `/learning/api/learning-operator/tasks/${taskId}/input`, 'POST', token,
            { requestId: randomUUID(), expectedTaskRevision: task.revision, answer: scripted.answer });
        }
        await new Promise(resolveDelay => setTimeout(resolveDelay, 1500));
        task = await api(base, `/learning/api/learning-operator/tasks/${taskId}`, 'GET', token);
      }
      row.result = { requestId, task: safeRow(task) }; row.status = 'CAPTURED'; await persistCheckpoint(runPath, checkpoint);
      if (!['COMPLETED', 'PARTIAL', 'FAILED', 'CANCELLED', 'EXPIRED'].includes(task.status)) {
        try { await api(base, `/learning/api/learning-operator/tasks/${taskId}/cancel`, 'POST', token,
          { requestId: randomUUID(), expectedTaskRevision: task.revision }); } catch { /* verify the cancellation outcome below */ }
        const after = await api(base, `/learning/api/learning-operator/tasks/${taskId}`, 'GET', token);
        if (after.status !== 'CANCELLED') { row.status = 'CLEANUP_UNKNOWN'; checkpoint.runStop = 'CLEANUP_NOT_VERIFIED'; }
        row.cleanupStatus = after.status;
      }
      const finalQuotaState = await quotaModule.readGeminiQuotaState(manifest.quota.configPath, root);
      if (!finalQuotaState.ready || finalQuotaState.halted) { row.status = 'HALT'; checkpoint.runStop = 'GEMINI_QUOTA_GUARD_HALTED'; }
      await persistCheckpoint(runPath, checkpoint);
      process.stdout.write(`${JSON.stringify({ status: row.status, caseId: next, runPath, quotaHalted: !finalQuotaState.ready || finalQuotaState.halted })}\n`);
    } catch (error) {
      const finalQuotaState = await quotaModule.readGeminiQuotaState(manifest.quota.configPath, root).catch(() => ({ halted: true }));
      row.status = finalQuotaState.halted ? 'HALT' : 'UNKNOWN'; checkpoint.runStop = finalQuotaState.halted ? 'GEMINI_QUOTA_GUARD_HALTED' : 'UNKNOWN_PROVIDER_OR_TASK_OUTCOME';
      const recovery = await recoverStartedTask(requestId, taskId, {
        getByRequestId: id => api(base, `/learning/api/learning-operator/tasks?requestId=${encodeURIComponent(id)}`, 'GET', token),
        getByTaskId: id => api(base, `/learning/api/learning-operator/tasks/${id}`, 'GET', token),
        cancel: (id, revision) => api(base, `/learning/api/learning-operator/tasks/${id}/cancel`, 'POST', token,
          { requestId: randomUUID(), expectedTaskRevision: revision }),
      });
      row.result = { requestId, task: recovery.task ?? safeRow(task), failure: safeErrorEvidence(error), recovery: recovery.recovery };
      await persistCheckpoint(runPath, checkpoint);
      process.stderr.write(`${error instanceof Error ? error.message : 'Gemini diagnostic stopped'}\n`);
    }
  }
}

async function login(base: string) {
  const require = createRequire(import.meta.url);
  const identities = require(resolve(root, 'scripts/lib/development-identities.cjs')) as {
    loadDevelopmentIdentityEnv(): void; resolveDevelopmentIdentities(): { id: string; email: string; password: string }[];
  };
  identities.loadDevelopmentIdentityEnv();
  const identity = identities.resolveDevelopmentIdentities().find(row => row.id === 'nexedu-canonical-student-free');
  if (!identity?.email || !identity.password) throw new Error('Development learner login is not configured');
  const result = await api(base, '/auth/login', 'POST', undefined, { email: identity.email, password: identity.password, rememberMe: false });
  if (typeof result?.accessToken !== 'string') throw new Error('Auth API did not return a development access token');
  return result.accessToken as string;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch(error => { process.stderr.write(`${error instanceof Error ? error.message : 'Gemini diagnostic failed'}\n`); process.exitCode = 1; });
}
