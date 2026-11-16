import { spawn } from 'node:child_process';
import { z } from 'zod';
import { deriveAgentTaskId } from '@lms/nestjs-common';
import { parseQualificationManifest, type QualificationManifest } from './qualification-runtime.js';

export type QualificationCaseSummary = {
  runId: string;
  jobIds: string[];
  requestIds: string[];
  attemptIds: string[];
  settlement: 'SETTLED' | 'NOT_SENT' | 'UNRESOLVED';
  physicalCalls: number;
  inputTokens: number | null;
  outputTokens: number | null;
  usdMicros: number | null;
  usdAccountingBasis: 'ALL_PHASES' | 'GENERATION_LEDGER';
  countCostUnreported: boolean;
  pendingOwnerOutcome: boolean;
  ownerEffectObserved: boolean;
  caseOutcome: 'SUCCESS' | 'FUNCTIONAL_FAIL' | 'PROVIDER_UNAVAILABLE' | 'HARNESS_FAILURE' | 'NOT_DISPATCHED';
  countTokensCalls?: number;
  generateCalls?: number;
  pinnedRoute?: { model: string; projectId: string; profileVersion: string };
  guardBreach?: boolean;
  draftCancelled?: boolean;
};

export type QualificationCorpus = {
  campaignId: string;
  authorizationRef: string;
  actorId: string;
  expiresAt: string;
  maxPhysicalCalls: number;
  maxInputTokens: number;
  maxOutputTokens: number;
  maxUsdMicros: number;
  usdAccountingBasis: 'ALL_PHASES' | 'GENERATION_LEDGER';
  continueOnSettledFunctionalFailure: boolean;
  continueOnProviderUnavailable: boolean;
  cases: { caseIds: string[]; manifest: QualificationManifest }[];
};

export type QualificationChildResult = { exitCode: number | null; summary?: QualificationCaseSummary };
export type QualificationCaseResult = { caseIds: string[]; status: QualificationCaseSummary['caseOutcome'] | 'NOT_RUN_AFTER_STOP';
  summary?: QualificationCaseSummary };
export type QualificationCorpusResult = {
  campaignId: string;
  status: 'COMPLETED' | 'COMPLETED_WITH_FAILURES' | 'STOPPED';
  stopReason?: string;
  cases: QualificationCaseResult[];
  physicalCalls: number | null;
  inputTokens: number | null;
  outputTokens: number | null;
  usdMicros: number | null;
  usdAccountingBasis: 'ALL_PHASES' | 'GENERATION_LEDGER';
  countCostUnreported: boolean;
};

const uuid = z.string().uuid();
const baseSummaryFields = {
  runId: uuid,
  jobIds: z.array(uuid),
  requestIds: z.array(uuid),
  attemptIds: z.array(uuid),
  settlement: z.enum(['SETTLED', 'NOT_SENT', 'UNRESOLVED']),
  inputTokens: z.number().int().min(0).max(Number.MAX_SAFE_INTEGER).nullable(),
  outputTokens: z.number().int().min(0).max(Number.MAX_SAFE_INTEGER).nullable(),
  usdMicros: z.number().int().min(0).max(Number.MAX_SAFE_INTEGER).nullable(),
  usdAccountingBasis: z.enum(['ALL_PHASES', 'GENERATION_LEDGER']),
  countCostUnreported: z.boolean(),
  pendingOwnerOutcome: z.boolean(),
  ownerEffectObserved: z.boolean(),
};

function validateCaseSummary(summary: QualificationCaseSummary, ctx: z.RefinementCtx): void {
  for (const key of ['jobIds', 'requestIds', 'attemptIds'] as const) {
    if (new Set(summary[key]).size !== summary[key].length) ctx.addIssue({ code: z.ZodIssueCode.custom, path: [key], message: 'DUPLICATE_SUMMARY_ID' });
  }
  if (summary.physicalCalls > summary.attemptIds.length
    || summary.settlement === 'SETTLED' && (!summary.requestIds.length || !summary.attemptIds.length || !summary.physicalCalls)
    || summary.settlement === 'NOT_SENT' && (summary.physicalCalls !== 0 || summary.inputTokens !== 0
      || summary.outputTokens !== 0 || summary.usdMicros !== 0 || summary.countCostUnreported)
    || summary.usdAccountingBasis === 'ALL_PHASES' && summary.countCostUnreported && summary.usdMicros !== null
    || summary.caseOutcome !== 'HARNESS_FAILURE' && !summary.jobIds.length
    || summary.caseOutcome === 'NOT_DISPATCHED' && (summary.settlement !== 'NOT_SENT' || summary.physicalCalls !== 0
      || summary.pendingOwnerOutcome || summary.ownerEffectObserved || summary.guardBreach === true || summary.draftCancelled === true)
    || summary.caseOutcome === 'SUCCESS' && (summary.settlement !== 'SETTLED' || !summary.jobIds.length
      || !summary.requestIds.length || !summary.attemptIds.length)) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'INCONSISTENT_SUMMARY' });
  }
}

const summarySchema = z.object({
  ...baseSummaryFields,
  physicalCalls: z.number().int().min(0).max(12),
  caseOutcome: z.enum(['SUCCESS', 'FUNCTIONAL_FAIL', 'PROVIDER_UNAVAILABLE', 'HARNESS_FAILURE']),
}).strict().superRefine(validateCaseSummary);

export const wpR4SummarySchema = z.object({
  ...baseSummaryFields,
  physicalCalls: z.number().int().min(0).max(72),
  countTokensCalls: z.number().int().min(0).max(36),
  generateCalls: z.number().int().min(0).max(36),
  usdAccountingBasis: z.literal('ALL_PHASES'),
  pinnedRoute: z.object({ model: z.string(), projectId: z.string(), profileVersion: z.string() }).strict(),
  guardBreach: z.boolean(),
  draftCancelled: z.boolean().optional(),
  caseOutcome: z.enum(['SUCCESS', 'FUNCTIONAL_FAIL', 'PROVIDER_UNAVAILABLE', 'HARNESS_FAILURE', 'NOT_DISPATCHED']),
}).strict().superRefine(validateCaseSummary);

const corpusShape = z.object({
  campaignId: uuid,
  authorizationRef: z.string().trim().min(1).max(120),
  actorId: z.string().trim().min(1).max(120),
  expiresAt: z.string().datetime(),
  maxPhysicalCalls: z.number().int().min(4).max(Number.MAX_SAFE_INTEGER),
  maxInputTokens: z.number().int().min(1).max(Number.MAX_SAFE_INTEGER),
  maxOutputTokens: z.number().int().min(1).max(Number.MAX_SAFE_INTEGER),
  maxUsdMicros: z.number().int().min(1).max(Number.MAX_SAFE_INTEGER),
  usdAccountingBasis: z.enum(['ALL_PHASES', 'GENERATION_LEDGER']).default('ALL_PHASES'),
  continueOnSettledFunctionalFailure: z.boolean().default(false),
  continueOnProviderUnavailable: z.boolean().default(false),
  cases: z.array(z.object({ caseIds: z.array(z.string()), manifest: z.unknown() }).strict()).length(15),
}).strict();

const expectedCaseIds = [
  ...Array.from({ length: 5 }, (_, index) => [`C${index * 2 + 1}`, `C${index * 2 + 2}`]),
  ...Array.from({ length: 10 }, (_, index) => [`O${index + 1}`]),
];

export function parseQualificationCaseSummary(value: unknown, wpR4Study = false): QualificationCaseSummary {
  const parsed = (wpR4Study ? wpR4SummarySchema : summarySchema).safeParse(value);
  if (!parsed.success) throw new TypeError('INVALID_AI_QUALIFICATION_CASE_SUMMARY');
  return parsed.data;
}

export function qualificationCaseExitCode(stageResult: 0 | 1, value: unknown, wpR4Study = false): 0 | 1 {
  let summary: QualificationCaseSummary;
  try { summary = parseQualificationCaseSummary(value, wpR4Study); }
  catch { return 1; }
  if (summary.pendingOwnerOutcome || summary.ownerEffectObserved || summary.settlement === 'UNRESOLVED'
    || summary.guardBreach === true
    || summary.inputTokens === null || summary.outputTokens === null || summary.usdMicros === null) return 1;
  if (summary.caseOutcome === 'SUCCESS') return stageResult === 0 ? 0 : 1;
  return summary.caseOutcome === 'FUNCTIONAL_FAIL' || summary.caseOutcome === 'PROVIDER_UNAVAILABLE'
    || summary.caseOutcome === 'NOT_DISPATCHED' ? 0 : 1;
}

export function assertQualificationAiRuntimeTarget(target: { service: string; connectionString: string },
  environment: Record<string, string | undefined>): void {
  if (target.service !== 'ai' || !target.connectionString || environment.DATABASE_URL_AI !== target.connectionString) {
    throw new TypeError('AI_QUALIFICATION_DATABASE_TARGET_MISMATCH');
  }
}

export function assertQualificationAiDatabaseIdentity(target: { service: string; database: string; schema: string },
  actual: { database?: unknown; schema?: unknown } | undefined): void {
  if (target.service !== 'ai' || actual?.database !== target.database || actual.schema !== target.schema) {
    throw new TypeError('AI_QUALIFICATION_DATABASE_TARGET_MISMATCH');
  }
}

export function requireQualificationCorpusApprovalBinding(): never {
  throw new TypeError('G_L_APPROVAL_BINDING_REQUIRED');
}

export function parseQualificationCorpus(raw: string): QualificationCorpus {
  try {
    const parsed = corpusShape.safeParse(JSON.parse(raw));
    if (!parsed.success || Date.parse(parsed.data.expiresAt) <= Date.now()) throw new TypeError();
    const manifests = parsed.data.cases.map(entry => parseQualificationManifest(JSON.stringify(entry.manifest)));
    const runIds = new Set<string>();
    const requestIds = new Set<string>();
    const cases = parsed.data.cases.map((entry, index) => {
      const manifest = manifests[index];
      const expectedScope = index < 5 ? 'COMPANION_ONLY' : 'OPERATOR_ONLY';
      const minPhysicalCalls = index < 5 ? 4 : 2;
      const ids = [manifest.requestIds.conversationCreate, ...manifest.requestIds.companion, manifest.requestIds.operator,
        ...(manifest.operatorDialogue?.replies.map(reply => reply.requestId) ?? []),
        ...(manifest.operatorDialogue?.changedGoal ? [manifest.operatorDialogue.changedGoal.requestId] : []),
        ...(manifest.draftCancel ? [manifest.draftCancel.requestId] : [])];
      if (JSON.stringify(entry.caseIds) !== JSON.stringify(expectedCaseIds[index])
        || manifest.mode !== 'LIVE' || manifest.actorId !== parsed.data.actorId
        || manifest.authorizationRef !== parsed.data.authorizationRef || manifest.usdAccountingBasis !== parsed.data.usdAccountingBasis
        || manifest.scope !== expectedScope || manifest.ownerApply
        || expectedScope === 'OPERATOR_ONLY' && (!manifest.operatorDialogue
          || manifest.resources?.taskId !== deriveAgentTaskId(manifest.actorId, manifest.requestIds.operator))
        || !manifest.allowance || manifest.allowance.maxPhysicalCalls < minPhysicalCalls
        || manifest.limits.maxPhysicalCalls < minPhysicalCalls || runIds.has(manifest.runId)
        || ids.some(id => requestIds.has(id))) throw new TypeError();
      runIds.add(manifest.runId);
      ids.forEach(id => requestIds.add(id));
      return { caseIds: entry.caseIds, manifest };
    });
    return { ...parsed.data, cases };
  } catch {
    throw new TypeError('INVALID_AI_QUALIFICATION_CORPUS');
  }
}

export async function runQualificationCorpus(corpusInput: QualificationCorpus,
  executeCase: (manifest: QualificationManifest, signal?: AbortSignal) => Promise<QualificationChildResult>,
  signal?: AbortSignal): Promise<QualificationCorpusResult> {
  const corpus = parseQualificationCorpus(JSON.stringify(corpusInput));
  const results: QualificationCaseResult[] = [];
  const jobIds = new Set<string>();
  const requestIds = new Set<string>();
  const attemptIds = new Set<string>();
  let physicalCalls = 0;
  let physicalCallsKnown = true;
  let inputTokens = 0;
  let outputTokens = 0;
  let usdMicros = 0;
  let countCostUnreported = false;
  let accountingKnown = true;
  let failedCases = 0;
  let stopReason: string | undefined;
  const isExpired = () => Date.parse(corpus.expiresAt) <= Date.now();

  const finishStopped = (reason: string, entry?: { caseIds: string[] }, status?: QualificationCaseResult['status'], summary?: QualificationCaseSummary) => {
    stopReason = reason;
    if (entry && !results.some(result => result.caseIds.join(',') === entry.caseIds.join(','))) {
      results.push({ caseIds: entry.caseIds, status: status ?? 'HARNESS_FAILURE', ...(summary ? { summary } : {}) });
    }
    const completed = new Set(results.map(result => result.caseIds.join(',')));
    for (const pending of corpus.cases) if (!completed.has(pending.caseIds.join(','))) {
      results.push({ caseIds: pending.caseIds, status: 'NOT_RUN_AFTER_STOP' });
    }
    return { campaignId: corpus.campaignId, status: 'STOPPED' as const, stopReason, cases: results,
      physicalCalls: physicalCallsKnown ? physicalCalls : null, inputTokens: accountingKnown ? inputTokens : null,
      outputTokens: accountingKnown ? outputTokens : null, usdMicros: accountingKnown ? usdMicros : null,
      usdAccountingBasis: corpus.usdAccountingBasis, countCostUnreported };
  };

  for (const entry of corpus.cases) {
    if (signal?.aborted) return finishStopped('PARENT_ABORTED');
    if (isExpired()) return finishStopped('AUTHORIZATION_EXPIRED');
    const source = entry.manifest;
    const remaining = { physicalCalls: corpus.maxPhysicalCalls - physicalCalls,
      inputTokens: corpus.maxInputTokens - inputTokens, outputTokens: corpus.maxOutputTokens - outputTokens,
      usdMicros: corpus.maxUsdMicros - usdMicros };
    const minimumPhysicalCalls = source.scope === 'COMPANION_ONLY' ? 4 : 2;
    const maxPhysicalCalls = Math.min(source.limits.maxPhysicalCalls, source.allowance!.maxPhysicalCalls, remaining.physicalCalls);
    const maxInputTokens = Math.min(source.allowance!.maxInputTokens ?? corpus.maxInputTokens, remaining.inputTokens);
    const maxOutputTokens = Math.min(source.allowance!.maxOutputTokens ?? corpus.maxOutputTokens, remaining.outputTokens);
    const maxUsdMicros = Math.min(source.allowance!.maxUsdMicros ?? corpus.maxUsdMicros, remaining.usdMicros);
    if (maxPhysicalCalls < minimumPhysicalCalls || maxInputTokens < 1 || maxOutputTokens < 1 || maxUsdMicros < 1) {
      return finishStopped('CAMPAIGN_CAP_INSUFFICIENT');
    }
    const manifest = parseQualificationManifest(JSON.stringify({ ...source,
      limits: { ...source.limits, maxPhysicalCalls }, allowance: { ...source.allowance, maxPhysicalCalls,
        maxInputTokens, maxOutputTokens, maxUsdMicros } }));

    let child: QualificationChildResult;
    const caseController = new AbortController();
    let expiryTimer: NodeJS.Timeout | undefined;
    const enforceExpiry = () => {
      const remaining = Date.parse(corpus.expiresAt) - Date.now();
      if (remaining <= 0) caseController.abort(new Error('AUTHORIZATION_EXPIRED'));
      else {
        expiryTimer = setTimeout(enforceExpiry, Math.min(remaining, 2_147_000_000));
        expiryTimer.unref();
      }
    };
    enforceExpiry();
    const caseSignal = signal ? AbortSignal.any([signal, caseController.signal]) : caseController.signal;
    try { child = await executeCase(manifest, caseSignal); }
    catch {
      physicalCallsKnown = false;
      accountingKnown = false;
      return finishStopped(signal?.aborted ? 'PARENT_ABORTED' : isExpired() ? 'AUTHORIZATION_EXPIRED' : 'CHILD_PROCESS_LOST',
        entry, 'HARNESS_FAILURE');
    } finally { if (expiryTimer) clearTimeout(expiryTimer); }
    if (!child.summary) {
      physicalCallsKnown = false;
      accountingKnown = false;
      return finishStopped(signal?.aborted ? 'PARENT_ABORTED' : isExpired() ? 'AUTHORIZATION_EXPIRED'
        : child.exitCode === null ? 'CHILD_PROCESS_LOST' : 'SUMMARY_MISSING', entry, 'HARNESS_FAILURE');
    }
    let summary: QualificationCaseSummary;
    try { summary = parseQualificationCaseSummary(child.summary); }
    catch { physicalCallsKnown = false; accountingKnown = false; return finishStopped('SUMMARY_INVALID', entry, 'HARNESS_FAILURE'); }
    if (summary.runId !== manifest.runId || summary.usdAccountingBasis !== corpus.usdAccountingBasis
      || summary.jobIds.some(id => jobIds.has(id))
      || summary.requestIds.some(id => requestIds.has(id)) || summary.attemptIds.some(id => attemptIds.has(id))) {
      physicalCallsKnown = false;
      accountingKnown = false;
      return finishStopped('SUMMARY_IDENTITY_MISMATCH', entry, 'HARNESS_FAILURE', summary);
    }
    summary.jobIds.forEach(id => jobIds.add(id));
    summary.requestIds.forEach(id => requestIds.add(id));
    summary.attemptIds.forEach(id => attemptIds.add(id));
    physicalCalls += summary.physicalCalls;
    countCostUnreported ||= summary.countCostUnreported;
    if ([summary.inputTokens, summary.outputTokens, summary.usdMicros].some(value => value === null)) accountingKnown = false;
    if (accountingKnown) {
      inputTokens += summary.inputTokens!;
      outputTokens += summary.outputTokens!;
      usdMicros += summary.usdMicros!;
    }
    const caseStatus = summary.caseOutcome;
    results.push({ caseIds: entry.caseIds, status: caseStatus, summary });
    if (summary.ownerEffectObserved) return finishStopped('OWNER_EFFECT_OBSERVED');
    if (summary.pendingOwnerOutcome) return finishStopped('OWNER_OUTCOME_PENDING');
    if (summary.settlement === 'UNRESOLVED') return finishStopped('ACCOUNTING_UNRESOLVED');
    if (child.exitCode !== 0) return finishStopped('CHILD_EXIT_NONZERO');
    if (summary.settlement === 'SETTLED' && !accountingKnown) return finishStopped('ACCOUNTING_SNAPSHOT_INCOMPLETE');
    if (summary.physicalCalls > maxPhysicalCalls || physicalCalls > corpus.maxPhysicalCalls
      || accountingKnown && (summary.inputTokens! > maxInputTokens || summary.outputTokens! > maxOutputTokens
        || summary.usdMicros! > maxUsdMicros || inputTokens > corpus.maxInputTokens
        || outputTokens > corpus.maxOutputTokens || usdMicros > corpus.maxUsdMicros)) {
      return finishStopped('CAMPAIGN_CAP_EXCEEDED');
    }
    if (signal?.aborted) return finishStopped('PARENT_ABORTED', entry, 'HARNESS_FAILURE', summary);
    if (isExpired()) return finishStopped('AUTHORIZATION_EXPIRED', entry, summary.caseOutcome, summary);
    if (summary.caseOutcome === 'HARNESS_FAILURE') return finishStopped('HARNESS_FAILURE');
    if (summary.caseOutcome === 'FUNCTIONAL_FAIL') {
      failedCases++;
      if (summary.settlement !== 'SETTLED') return finishStopped('FUNCTIONAL_FAILURE_NOT_SETTLED');
      if (!corpus.continueOnSettledFunctionalFailure) return finishStopped('SETTLED_FUNCTIONAL_FAILURE');
    }
    if (summary.caseOutcome === 'PROVIDER_UNAVAILABLE') {
      failedCases++;
      if (summary.settlement !== 'SETTLED') return finishStopped('PROVIDER_UNAVAILABLE_NOT_SETTLED');
      if (!corpus.continueOnProviderUnavailable) return finishStopped('SETTLED_PROVIDER_UNAVAILABLE');
    }
  }

  return { campaignId: corpus.campaignId, status: failedCases ? 'COMPLETED_WITH_FAILURES' : 'COMPLETED',
    cases: results, physicalCalls, inputTokens: accountingKnown ? inputTokens : null,
    outputTokens: accountingKnown ? outputTokens : null, usdMicros: accountingKnown ? usdMicros : null,
    usdAccountingBasis: corpus.usdAccountingBasis, countCostUnreported };
}

function stageInput(manifest: QualificationManifest): string {
  const stages = manifest.scope === 'COMPANION_ONLY' ? ['conversation', 'companion:0', 'companion:1', 'companion:readback']
    : ['operator:admit', 'operator', ...(manifest.draftCancel ? ['operator:cancel'] : [])];
  return `${stages.join('\n')}\n`;
}

export async function runQualificationChildProcess(command: string, args: readonly string[], manifest: QualificationManifest,
  signal?: AbortSignal, childEnvironment: NodeJS.ProcessEnv = process.env, shutdownTimeoutMs = 35_000): Promise<QualificationChildResult> {
  if (signal?.aborted) return { exitCode: null };
  return new Promise(resolve => {
    let stdout = '';
    let overflow = false;
    let settled = false;
    let terminationRequested = false;
    let killTimer: NodeJS.Timeout | undefined;
    const child = spawn(command, [...args], { stdio: ['pipe', 'pipe', 'ignore', 'pipe'], env: { ...childEnvironment,
      AI_QUALIFICATION_MODE: manifest.mode,
      NEXEDU_AI_QUALIFICATION_MANIFEST_JSON: JSON.stringify(manifest),
      NEXEDU_AI_QUALIFICATION_PARENT_PIPE: '3',
      NEXEDU_AI_QUALIFICATION_PARENT_PID: String(process.pid) }, windowsHide: true });
    const livenessPipe = child.stdio[3] as NodeJS.WritableStream;
    const sendHeartbeat = () => {
      try { livenessPipe.write('QUALIFICATION_HEARTBEAT\n'); }
      catch { kill(); }
    };
    const heartbeat = setInterval(sendHeartbeat, 500);
    heartbeat.unref();
    sendHeartbeat();
    const stopHeartbeat = () => clearInterval(heartbeat);
    const kill = () => {
      if (terminationRequested) return;
      terminationRequested = true;
      try { livenessPipe.write('QUALIFICATION_STOP\n'); } catch { /* The child will detect pipe loss. */ }
      if (process.platform !== 'win32') child.kill('SIGTERM');
      killTimer ??= setTimeout(() => child.kill('SIGKILL'), shutdownTimeoutMs);
      killTimer.unref();
    };
    const onAbort = () => kill();
    signal?.addEventListener('abort', onAbort, { once: true });
    child.stdout!.setEncoding('utf8');
    child.stdout!.on('data', (chunk: string) => {
      stdout += chunk;
      if (Buffer.byteLength(stdout, 'utf8') > 2_000_000) { overflow = true; kill(); }
    });
    child.stdin!.on('error', () => kill());
    livenessPipe.on('error', () => kill());
    child.once('error', () => {
      if (settled) return;
      settled = true;
      stopHeartbeat();
      signal?.removeEventListener('abort', onAbort);
      if (killTimer) clearTimeout(killTimer);
      resolve({ exitCode: null });
    });
    child.once('close', code => {
      if (settled) return;
      settled = true;
      stopHeartbeat();
      signal?.removeEventListener('abort', onAbort);
      if (killTimer) clearTimeout(killTimer);
      if (overflow) return resolve({ exitCode: null });
      const lines = stdout.split(/\r?\n/u).map(line => line.trim()).filter(Boolean);
      let summary: QualificationCaseSummary | undefined;
      if (lines.length) {
        try {
          const last = JSON.parse(lines.at(-1)!) as Record<string, unknown>;
          if (last.event === 'CASE_SUMMARY' && lines.filter(line => {
            try { return (JSON.parse(line) as Record<string, unknown>).event === 'CASE_SUMMARY'; } catch { return false; }
          }).length === 1) {
            const { event: _event, ...value } = last;
            summary = parseQualificationCaseSummary(value, Boolean(manifest.wpR4Study));
          }
        } catch { /* The coordinator treats malformed or absent final proof as a stop. */ }
      }
      resolve({ exitCode: code, ...(summary ? { summary } : {}) });
    });
    child.stdin!.end(stageInput(manifest));
  });
}
