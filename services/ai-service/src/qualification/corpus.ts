import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { z } from 'zod';
import { deriveAgentTaskId } from '@lms/nestjs-common';
import { parseQualificationBudgetUsageSnapshot, parseQualificationManifest, type QualificationManifest } from './qualification-runtime.js';
import type { QualificationBudgetUsageSnapshot } from '../capabilities/qualification-call-budget.js';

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
  providerEvidence?: {
    complete: boolean;
    pinnedRoute: { model: string; projectId: string; profileVersion: string } | null;
    requests: { requestId: string; provider: string | null; status: string; route: { model: string; projectId: string; profileVersion: string } | null }[];
    attempts: { requestId: string; attemptId: string; phase: 'COUNT_TOKENS' | 'GENERATE';
      dispatchState: 'NOT_SENT' | 'RESERVED' | 'DISPATCHING' | 'SETTLED' | 'UNKNOWN'; settledAt: string | null;
      inputTokens: number | null; outputTokens: number | null; usdMicros: number | null;
      costBasis: 'REPORTED' | 'ESTIMATED' | 'MALFORMED' | 'MISSING' | 'UNKNOWN' | 'NOT_APPLICABLE';
      accountingLimitExceeded: boolean;
      cachedTokens?: number; reasoningTokens?: number }[];
  };
  countTokensCalls?: number;
  generateCalls?: number;
  pinnedRoute?: { model: string; projectId: string; profileVersion: string };
  guardBreach?: boolean;
  draftCancelled?: boolean;
  retainedUnknownRequestIds?: string[];
  activeBackupRequestId?: string;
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

export type QualificationChildResult = { exitCode: number | null; summary?: QualificationCaseSummary;
  budgetSnapshot?: QualificationBudgetUsageSnapshot; operatorSegments?: z.infer<typeof deepseekSegmentSchema>[] };
export type QualificationCaseResult = { caseIds: string[]; status: QualificationCaseSummary['caseOutcome'] | 'NOT_RUN_AFTER_STOP';
  summary?: QualificationCaseSummary; operatorSegments?: QualificationChildResult['operatorSegments'] };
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
  retainedUnknownRequestIds: z.array(uuid).max(1).optional(),
  activeBackupRequestId: uuid.optional(),
  providerEvidence: z.object({
    complete: z.boolean(),
    pinnedRoute: z.object({ model: z.string().min(1).max(160), projectId: z.string().min(1).max(160),
      profileVersion: z.string().min(1).max(160) }).strict().nullable(),
    requests: z.array(z.object({ requestId: uuid, provider: z.string().max(32).nullable(), status: z.string().min(1).max(32),
      route: z.object({ model: z.string().min(1).max(160), projectId: z.string().min(1).max(160),
        profileVersion: z.string().min(1).max(160) }).strict().nullable() }).strict()).max(48),
    attempts: z.array(z.object({ requestId: uuid, attemptId: z.string().min(1).max(160),
      phase: z.enum(['COUNT_TOKENS', 'GENERATE']), dispatchState: z.enum(['NOT_SENT', 'RESERVED', 'DISPATCHING', 'SETTLED', 'UNKNOWN']),
      settledAt: z.string().datetime().nullable(),
      inputTokens: z.number().int().min(0).max(Number.MAX_SAFE_INTEGER).nullable(),
      outputTokens: z.number().int().min(0).max(Number.MAX_SAFE_INTEGER).nullable(),
      usdMicros: z.number().int().min(0).max(Number.MAX_SAFE_INTEGER).nullable(),
      costBasis: z.enum(['REPORTED', 'ESTIMATED', 'MALFORMED', 'MISSING', 'UNKNOWN', 'NOT_APPLICABLE']),
      accountingLimitExceeded: z.boolean(),
      cachedTokens: z.number().int().min(0).max(Number.MAX_SAFE_INTEGER).optional(),
      reasoningTokens: z.number().int().min(0).max(Number.MAX_SAFE_INTEGER).optional() }).strict()).max(48),
  }).strict().optional(),
};

function validateCaseSummary(summary: QualificationCaseSummary, ctx: z.RefinementCtx): void {
  for (const key of ['jobIds', 'requestIds', 'attemptIds'] as const) {
    if (new Set(summary[key]).size !== summary[key].length) ctx.addIssue({ code: z.ZodIssueCode.custom, path: [key], message: 'DUPLICATE_SUMMARY_ID' });
  }
  const retainedUnknown = summary.retainedUnknownRequestIds ?? [];
  const hasRetainedUnknownLineage = retainedUnknown.length === 1 && Boolean(summary.activeBackupRequestId)
    && summary.settlement === 'UNRESOLVED' && summary.caseOutcome === 'SUCCESS'
    && retainedUnknown.every(id => summary.requestIds.includes(id))
    && summary.requestIds.includes(summary.activeBackupRequestId!)
    && !retainedUnknown.includes(summary.activeBackupRequestId!);
  const hasPartialRetainedUnknownLineage = retainedUnknown.length > 0 || summary.activeBackupRequestId !== undefined;
  const evidence = summary.providerEvidence;
  if (evidence?.complete && (evidence.requests.length !== summary.requestIds.length
    || new Set(evidence.requests.map(request => request.requestId)).size !== evidence.requests.length
    || evidence.requests.some(request => !summary.requestIds.includes(request.requestId))
    || evidence.attempts.length !== summary.attemptIds.length
    || new Set(evidence.attempts.map(attempt => attempt.attemptId)).size !== evidence.attempts.length
    || evidence.attempts.some(attempt => !summary.requestIds.includes(attempt.requestId)
      || !summary.attemptIds.includes(attempt.attemptId)))) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['providerEvidence'], message: 'INCOMPLETE_PROVIDER_EVIDENCE' });
  }
  if (summary.physicalCalls > summary.attemptIds.length
    || summary.settlement === 'SETTLED' && (!summary.requestIds.length || !summary.attemptIds.length || !summary.physicalCalls)
    || summary.settlement === 'NOT_SENT' && (summary.physicalCalls !== 0 || summary.inputTokens !== 0
      || summary.outputTokens !== 0 || summary.usdMicros !== 0 || summary.countCostUnreported)
    || summary.usdAccountingBasis === 'ALL_PHASES' && summary.countCostUnreported && summary.usdMicros !== null
    || summary.caseOutcome !== 'HARNESS_FAILURE' && !summary.jobIds.length
    || summary.caseOutcome === 'NOT_DISPATCHED' && (summary.settlement !== 'NOT_SENT' || summary.physicalCalls !== 0
      || summary.pendingOwnerOutcome || summary.ownerEffectObserved || summary.guardBreach === true || summary.draftCancelled === true)
    || hasPartialRetainedUnknownLineage && !hasRetainedUnknownLineage
    || summary.caseOutcome === 'SUCCESS' && (summary.settlement !== (hasRetainedUnknownLineage ? 'UNRESOLVED' : 'SETTLED') || !summary.jobIds.length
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
  cases: z.array(z.object({ caseIds: z.array(z.string()), manifest: z.unknown() }).strict()).max(15),
}).strict();

const expectedCaseIds = [
  ...Array.from({ length: 5 }, (_, index) => [`C${index * 2 + 1}`, `C${index * 2 + 2}`]),
  ...Array.from({ length: 10 }, (_, index) => [`O${index + 1}`]),
];

const deepseekCaseIds = ['G-001', 'G-004', 'G-008', 'G-012', 'G-039', 'G-042',
  'T-004', 'T-009', 'T-011', 'T-012', 'T-019', 'T-020'].map(id => [id]);
const deepseekSegmentSchema = z.object({
  runId: uuid, status: z.string().max(40), revision: z.number().int().positive(), elapsedMs: z.number().int().nonnegative(),
  counters: z.object({ decisions: z.number().int().nonnegative(), tools: z.number().int().nonnegative() }).strict(),
  toolTrace: z.array(z.object({ name: z.string().max(80), status: z.string().max(40), sourceRefs: z.array(z.string().max(200)) })).max(80),
  question: z.string().max(500).optional(),
  proposal: z.object({ operationId: uuid, proposalRevision: z.number().int().positive(), skillRoadmapIds: z.array(z.string().max(120)).max(3),
    canonicalItemIds: z.array(z.string().max(120)).max(500) }).strict().optional(),
});
const deepseekRefinements: Readonly<Record<string, string>> = {
  'T-004': 'Keep the grouping and aggregation foundations for a two-week beginner plan.',
  'T-011': 'Keep reusable Python modules and error handling for a two-week beginner plan.',
};

export function assertDeepSeekOperatorFixtures(corpus: QualificationCorpus, source: Buffer): void {
  if (createHash('sha256').update(source).digest('hex') !== '4d46aa75642a12f17cf71b666ed1d7981fe125c28a827f8bf874b37f5fc60169') {
    throw new TypeError('DEEPSEEK_OPERATOR_FIXTURE_MISMATCH');
  }
  const { cases } = JSON.parse(source.toString('utf-8')) as { cases: Array<{ id: string; prompt: string;
    learnerScript: Array<{ answer: string }> }> };
  for (const { caseIds: [id], manifest } of corpus.cases) {
    const fixture = cases.find(entry => entry.id === id);
    if (!fixture || manifest.admissions?.operator?.goal !== fixture.prompt
      || JSON.stringify(manifest.operatorDialogue?.replies.map(reply => reply.answer))
        !== JSON.stringify(fixture.learnerScript.map(reply => reply.answer))
      || manifest.operatorDialogue?.changedGoal?.text !== deepseekRefinements[id]) {
      throw new TypeError('DEEPSEEK_OPERATOR_FIXTURE_MISMATCH');
    }
  }
}

export function parseQualificationCaseSummary(value: unknown, wpR4Study = false): QualificationCaseSummary {
  const parsed = (wpR4Study ? wpR4SummarySchema : summarySchema).safeParse(value);
  if (!parsed.success) throw new TypeError('INVALID_AI_QUALIFICATION_CASE_SUMMARY');
  return parsed.data;
}

export function qualificationCaseExitCode(stageResult: 0 | 1, value: unknown, wpR4Study = false,
  admissionDrainFailed = false): 0 | 1 {
  if (admissionDrainFailed) return 1;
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

const hotfixApprovalSchema = z.object({
  version: z.literal(1), kind: z.literal('MULTI_PROVIDER_HOTFIX_PO_APPROVAL'), status: z.literal('APPROVED'),
  approvedBy: z.literal('PO'), authorizationRef: z.string().trim().min(1).max(120), campaignId: z.string().uuid(),
  actorId: z.string().trim().min(1).max(120), environment: z.literal('development'), ownerApply: z.literal(false),
  model: z.literal('inclusionai/ling-3.2-flash:free'), endpointTag: z.literal('antdigital/fp8'),
  accountAlias: z.string().trim().min(1).max(64), profileVersion: z.string().trim().min(1).max(120),
  dataCollection: z.literal('deny'), zeroDataRetention: z.literal(true),
  approvedAt: z.string().datetime(), boundAt: z.string().datetime(), expiresAt: z.string().datetime(),
  corpusSha256: z.string().regex(/^[a-f0-9]{64}$/u),
  limits: z.object({ maxPhysicalCalls: z.literal(48), maxInputTokens: z.literal(1_008_000), maxOutputTokens: z.literal(126_000),
    maxGeminiUsdMicros: z.literal(750), maxOpenRouterUsdMicros: z.literal(0), maxGeminiCountTokensCalls: z.literal(6),
    maxGeminiGenerateCalls: z.literal(6), maxOpenRouterGenerateCalls: z.literal(36),
    maxDecisionInputTokens: z.literal(24_000), maxDecisionOutputTokens: z.literal(3_000),
    maxWindowMs: z.literal(45 * 60_000), concurrency: z.literal(1) }).strict(),
}).strict();

const deepseekApprovalSchema = hotfixApprovalSchema.pick({ version: true, status: true, approvedBy: true,
  authorizationRef: true, campaignId: true, actorId: true, environment: true, ownerApply: true,
  boundAt: true, expiresAt: true, corpusSha256: true }).extend({
  kind: z.literal('DEEPSEEK_OPERATOR_PO_APPROVAL'),
  pinnedRoute: z.object({ model: z.literal('deepseek-v4-flash'), projectId: z.string().min(1), profileVersion: z.string().min(1) }).strict(),
  limits: corpusShape.pick({ maxPhysicalCalls: true, maxInputTokens: true, maxOutputTokens: true, maxUsdMicros: true })
    .extend({ concurrency: z.literal(1) }),
});

export function requireQualificationCorpusApprovalBinding(
  corpus?: QualificationCorpus,
  rawRecordJson?: string,
  nowMs = Date.now(),
): z.infer<typeof hotfixApprovalSchema> | z.infer<typeof deepseekApprovalSchema> {
  if (!corpus || !rawRecordJson?.trim()) throw new TypeError('G_L_APPROVAL_BINDING_REQUIRED');
  let raw: unknown;
  try { raw = JSON.parse(rawRecordJson); } catch { throw new TypeError('G_L_APPROVAL_BINDING_REQUIRED'); }
  const corpusSha256 = createHash('sha256').update(JSON.stringify(corpus), 'utf8').digest('hex');
  if (corpus.cases[0]?.manifest.qualificationProvider === 'DEEPSEEK') {
    const parsed = deepseekApprovalSchema.safeParse(raw);
    if (!parsed.success) throw new TypeError('DEEPSEEK_OPERATOR_APPROVAL_BINDING_REQUIRED');
    const record = parsed.data;
    const boundAt = Date.parse(record.boundAt);
    const expiresAt = Date.parse(record.expiresAt);
    if (boundAt > nowMs || nowMs >= expiresAt || expiresAt - boundAt > 45 * 60_000
      || corpus.expiresAt !== record.expiresAt || corpus.authorizationRef !== record.authorizationRef
      || corpus.campaignId !== record.campaignId || corpus.actorId !== record.actorId || corpusSha256 !== record.corpusSha256
      || corpus.maxPhysicalCalls > record.limits.maxPhysicalCalls || corpus.maxInputTokens > record.limits.maxInputTokens
      || corpus.maxOutputTokens > record.limits.maxOutputTokens || corpus.maxUsdMicros > record.limits.maxUsdMicros
      || corpus.cases.some(({ manifest }) => manifest.pinnedRoute?.model !== record.pinnedRoute.model
        || manifest.pinnedRoute.projectId !== record.pinnedRoute.projectId
        || manifest.pinnedRoute.profileVersion !== record.pinnedRoute.profileVersion)) {
      throw new TypeError('DEEPSEEK_OPERATOR_APPROVAL_BINDING_REQUIRED');
    }
    return record;
  }
  const parsed = hotfixApprovalSchema.safeParse(raw);
  if (!parsed.success) throw new TypeError('G_L_APPROVAL_BINDING_REQUIRED');
  const record = parsed.data;
  const approvedAt = Date.parse(record.approvedAt);
  const boundAt = Date.parse(record.boundAt);
  const expiresAt = Date.parse(record.expiresAt);
  const routes = corpus.cases.map(entry => entry.manifest.openRouterRoute).filter((route): route is NonNullable<typeof route> => Boolean(route));
  const hasGeminiQualification = corpus.cases.some(entry => entry.manifest.qualificationProvider === 'GEMINI');
  const hasOpenRouterQualification = corpus.cases.some(entry => entry.manifest.qualificationProvider === 'OPENROUTER');
  const routeMatches = routes.every(route => route.model === record.model && route.endpointTag === record.endpointTag
    && route.accountAlias === record.accountAlias && route.profileVersion === record.profileVersion
    && route.endpoint === 'https://openrouter.ai/api/v1/chat/completions'
    && route.quotaWindow.basis === 'LOCAL_ALLOWANCE' && Date.parse(route.quotaWindow.startAt) === boundAt
    && Date.parse(route.quotaWindow.snapshotAt) === boundAt && Date.parse(route.quotaWindow.endAt) === expiresAt
    && route.quotaWindow.requestsUsed === 0 && route.quotaWindow.requestsRemaining === 36 && route.quotaWindow.limit === 36
    && route.providerCallLimits.geminiCountTokensCalls === 6 && route.providerCallLimits.geminiGenerateCalls === 6
    && route.providerCallLimits.openRouterGenerateCalls === 36);
  if (!Number.isSafeInteger(approvedAt) || !Number.isSafeInteger(boundAt) || !Number.isSafeInteger(expiresAt)
    || approvedAt > boundAt || boundAt > nowMs || nowMs >= expiresAt || expiresAt <= boundAt
    || expiresAt - boundAt > record.limits.maxWindowMs
    || corpus.expiresAt !== record.expiresAt || corpus.authorizationRef !== record.authorizationRef
    || corpus.campaignId !== record.campaignId || corpus.actorId !== record.actorId
    || corpus.maxPhysicalCalls > record.limits.maxPhysicalCalls || corpus.maxInputTokens > record.limits.maxInputTokens
    || corpus.maxOutputTokens > record.limits.maxOutputTokens || corpus.maxUsdMicros > record.limits.maxGeminiUsdMicros
    || corpus.usdAccountingBasis !== 'ALL_PHASES' || corpus.continueOnSettledFunctionalFailure
    || corpus.continueOnProviderUnavailable || corpusSha256 !== record.corpusSha256 || routes.length !== corpus.cases.length
    || !hasGeminiQualification || !hasOpenRouterQualification || !routeMatches
    || corpus.cases.some(entry => entry.manifest.mode !== 'LIVE' || entry.manifest.actorId !== record.actorId
      || entry.manifest.authorizationRef !== record.authorizationRef || entry.manifest.ownerApply === true
      || entry.manifest.openRouterRoute && entry.manifest.expiresAt !== record.expiresAt)) {
    throw new TypeError('G_L_APPROVAL_BINDING_REQUIRED');
  }
  return record;
}

export function parseQualificationCorpus(raw: string): QualificationCorpus {
  try {
    const parsed = corpusShape.safeParse(JSON.parse(raw));
    if (!parsed.success || Date.parse(parsed.data.expiresAt) <= Date.now()) throw new TypeError();
    const manifests = parsed.data.cases.map(entry => parseQualificationManifest(JSON.stringify(entry.manifest)));
    const deepseek = manifests[0]?.qualificationProvider === 'DEEPSEEK';
    const cohort = deepseek ? deepseekCaseIds : expectedCaseIds;
    if (manifests.length !== cohort.length) throw new TypeError();
    const runIds = new Set<string>();
    const requestIds = new Set<string>();
    const cases = parsed.data.cases.map((entry, index) => {
      const manifest = manifests[index];
      const expectedScope = !deepseek && index < 5 ? 'COMPANION_ONLY' : 'OPERATOR_ONLY';
      const minPhysicalCalls = deepseek ? 1 : index < 5 ? 4 : 2;
      const ids = [manifest.requestIds.conversationCreate, ...manifest.requestIds.companion, manifest.requestIds.operator,
        ...(manifest.operatorDialogue?.replies.map(reply => reply.requestId) ?? []),
        ...(manifest.operatorDialogue?.changedGoal ? [manifest.operatorDialogue.changedGoal.requestId] : []),
        ...(manifest.draftCancel ? [manifest.draftCancel.requestId] : [])];
      if (JSON.stringify(entry.caseIds) !== JSON.stringify(cohort[index])
        || (manifest.qualificationProvider === 'DEEPSEEK') !== deepseek
        || deepseek && manifest.expiresAt !== parsed.data.expiresAt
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
  executeCase: (manifest: QualificationManifest, signal?: AbortSignal,
    budgetSnapshot?: QualificationBudgetUsageSnapshot) => Promise<QualificationChildResult>,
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
  let sharedBudgetSnapshot: QualificationBudgetUsageSnapshot | undefined;
  const sharedSnapshotRequired = corpus.cases.some(entry => Boolean(entry.manifest.openRouterRoute));
  const sharedProviderCaps = corpus.cases.find(entry => entry.manifest.openRouterRoute)?.manifest.openRouterRoute?.providerCallLimits;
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
    const deepseek = source.qualificationProvider === 'DEEPSEEK';
    const remaining = { physicalCalls: corpus.maxPhysicalCalls - physicalCalls,
      inputTokens: corpus.maxInputTokens - inputTokens, outputTokens: corpus.maxOutputTokens - outputTokens,
      usdMicros: corpus.maxUsdMicros - usdMicros };
    const minimumPhysicalCalls = deepseek ? 1 : source.scope === 'COMPANION_ONLY' ? 4 : 2;
    const casePhysicalCalls = Math.min(source.limits.maxPhysicalCalls, source.allowance!.maxPhysicalCalls);
    const caseInputTokens = Math.min(source.allowance!.maxInputTokens ?? corpus.maxInputTokens, corpus.maxInputTokens);
    const caseOutputTokens = Math.min(source.allowance!.maxOutputTokens ?? corpus.maxOutputTokens, corpus.maxOutputTokens);
    const caseUsdMicros = Math.min(source.allowance!.maxUsdMicros ?? corpus.maxUsdMicros, corpus.maxUsdMicros);
    const maxPhysicalCalls = sharedBudgetSnapshot
      ? Math.min(corpus.maxPhysicalCalls, sharedBudgetSnapshot.calls + casePhysicalCalls)
      : Math.min(casePhysicalCalls, remaining.physicalCalls);
    const maxInputTokens = sharedBudgetSnapshot
      ? Math.min(corpus.maxInputTokens, sharedBudgetSnapshot.inputTokens + caseInputTokens)
      : Math.min(caseInputTokens, remaining.inputTokens);
    const maxOutputTokens = sharedBudgetSnapshot
      ? Math.min(corpus.maxOutputTokens, sharedBudgetSnapshot.outputTokens + caseOutputTokens)
      : Math.min(caseOutputTokens, remaining.outputTokens);
    const maxUsdMicros = sharedBudgetSnapshot
      ? Math.min(corpus.maxUsdMicros, sharedBudgetSnapshot.usdMicros + caseUsdMicros)
      : Math.min(caseUsdMicros, remaining.usdMicros);
    const maxCountTokensCalls = Math.min(sharedProviderCaps?.geminiCountTokensCalls ?? corpus.maxPhysicalCalls,
      (sharedBudgetSnapshot?.countTokensCalls ?? 0) + (source.maxCountTokensCalls ?? casePhysicalCalls));
    const maxGenerateCalls = Math.min(sharedProviderCaps
      ? sharedProviderCaps.geminiGenerateCalls + sharedProviderCaps.openRouterGenerateCalls : corpus.maxPhysicalCalls,
    (sharedBudgetSnapshot?.generateCalls ?? 0) + (source.maxGenerateCalls ?? casePhysicalCalls));
    if (remaining.physicalCalls < minimumPhysicalCalls || remaining.inputTokens < 1 || remaining.outputTokens < 1
      || remaining.usdMicros < 1 || casePhysicalCalls < minimumPhysicalCalls
      || deepseek && (remaining.physicalCalls < casePhysicalCalls || remaining.inputTokens < source.allowance!.maxInputTokens!
        || remaining.outputTokens < source.allowance!.maxOutputTokens! || remaining.usdMicros < source.allowance!.maxUsdMicros!)) {
      return finishStopped('CAMPAIGN_CAP_INSUFFICIENT');
    }
    const manifest = deepseek ? source : parseQualificationManifest(JSON.stringify({ ...source,
      maxCountTokensCalls, maxGenerateCalls,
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
    try { child = await executeCase(manifest, caseSignal, sharedBudgetSnapshot); }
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
    const operatorSegments = child.operatorSegments;
    results.push({ caseIds: entry.caseIds, status: caseStatus, summary, ...(operatorSegments ? { operatorSegments } : {}) });
    if (summary.ownerEffectObserved) return finishStopped('OWNER_EFFECT_OBSERVED');
    if (summary.pendingOwnerOutcome) return finishStopped('OWNER_OUTCOME_PENDING');
    if (summary.settlement === 'UNRESOLVED') return finishStopped('ACCOUNTING_UNRESOLVED');
    if (child.exitCode !== 0) return finishStopped('CHILD_EXIT_NONZERO');
    if (deepseek && (!operatorSegments?.length || operatorSegments.some(segment => segment.runId !== source.runId)
      || caseStatus === 'SUCCESS' && !operatorSegments.at(-1)?.proposal)) return finishStopped('DEEPSEEK_OPERATOR_EVIDENCE_INCOMPLETE');
    if (deepseek && (!summary.providerEvidence?.complete || summary.providerEvidence.attempts.some(attempt => attempt.accountingLimitExceeded)
      || summary.providerEvidence.pinnedRoute?.model !== source.pinnedRoute?.model
      || summary.providerEvidence.pinnedRoute?.projectId !== source.pinnedRoute?.projectId
      || summary.providerEvidence.pinnedRoute?.profileVersion !== source.pinnedRoute?.profileVersion)) {
      return finishStopped('DEEPSEEK_OPERATOR_LEDGER_EVIDENCE_INCOMPLETE');
    }
    if (summary.settlement === 'SETTLED' && !accountingKnown) return finishStopped('ACCOUNTING_SNAPSHOT_INCOMPLETE');
    if ((sharedSnapshotRequired || sharedBudgetSnapshot) && !child.budgetSnapshot) {
      return finishStopped('SHARED_BUDGET_SNAPSHOT_MISSING', entry, 'HARNESS_FAILURE', summary);
    }
    if (deepseek && (!child.budgetSnapshot || child.budgetSnapshot.freeProviderCostAnomaly
      || child.budgetSnapshot.countTokensCalls !== 0 || child.budgetSnapshot.calls !== summary.physicalCalls
      || child.budgetSnapshot.providerPhaseCalls?.deepseekGenerateCalls !== summary.physicalCalls
      || child.budgetSnapshot.inputTokens !== summary.inputTokens || child.budgetSnapshot.outputTokens !== summary.outputTokens
      || child.budgetSnapshot.usdMicros !== summary.usdMicros)) {
      return finishStopped('DEEPSEEK_OPERATOR_ACCOUNTING_MISMATCH');
    }
    if (!deepseek && child.budgetSnapshot) {
      let nextSnapshot: QualificationBudgetUsageSnapshot;
      try { nextSnapshot = parseQualificationBudgetUsageSnapshot(child.budgetSnapshot, true); }
      catch { return finishStopped('SHARED_BUDGET_SNAPSHOT_INVALID', entry, 'HARNESS_FAILURE', summary); }
      const previous = sharedBudgetSnapshot;
      const previousPhases = new Set(previous?.seenRequestPhases ?? []);
      const previousProviderCalls = previous?.providerPhaseCalls ?? {
        geminiCountTokensCalls: 0, geminiGenerateCalls: 0, openRouterGenerateCalls: 0,
      };
      const currentProviderCalls = nextSnapshot.providerPhaseCalls;
      if (!currentProviderCalls || nextSnapshot.openRouterCostAnomaly === undefined) {
        return finishStopped('SHARED_BUDGET_SNAPSHOT_INVALID', entry, 'HARNESS_FAILURE', summary);
      }
      if (previous && (nextSnapshot.calls < previous.calls || nextSnapshot.countTokensCalls < previous.countTokensCalls
        || nextSnapshot.generateCalls < previous.generateCalls || nextSnapshot.inputTokens < previous.inputTokens
        || nextSnapshot.outputTokens < previous.outputTokens || nextSnapshot.usdMicros < previous.usdMicros
        || nextSnapshot.windowDeadlineMs !== previous.windowDeadlineMs
        || nextSnapshot.openRouterCostAnomaly !== previous.openRouterCostAnomaly && previous.openRouterCostAnomaly === true
        || [...previousPhases].some(phase => !nextSnapshot.seenRequestPhases.includes(phase))
        || currentProviderCalls.geminiCountTokensCalls < previousProviderCalls.geminiCountTokensCalls
        || currentProviderCalls.geminiGenerateCalls < previousProviderCalls.geminiGenerateCalls
        || currentProviderCalls.openRouterGenerateCalls < previousProviderCalls.openRouterGenerateCalls)) {
        return finishStopped('SHARED_BUDGET_SNAPSHOT_REGRESSED', entry, 'HARNESS_FAILURE', summary);
      }
      const caps = sharedProviderCaps;
      if (nextSnapshot.calls > corpus.maxPhysicalCalls || nextSnapshot.inputTokens > corpus.maxInputTokens
        || nextSnapshot.outputTokens > corpus.maxOutputTokens || nextSnapshot.usdMicros > corpus.maxUsdMicros
        || caps && (currentProviderCalls.geminiCountTokensCalls > caps.geminiCountTokensCalls
          || currentProviderCalls.geminiGenerateCalls > caps.geminiGenerateCalls
          || currentProviderCalls.openRouterGenerateCalls > caps.openRouterGenerateCalls)
        || nextSnapshot.openRouterCostAnomaly === true) {
        return finishStopped('SHARED_BUDGET_CAP_EXCEEDED', entry, 'HARNESS_FAILURE', summary);
      }
      sharedBudgetSnapshot = nextSnapshot;
    }
    if (summary.physicalCalls > casePhysicalCalls || physicalCalls > corpus.maxPhysicalCalls
      || accountingKnown && (summary.inputTokens! > caseInputTokens || summary.outputTokens! > caseOutputTokens
        || summary.usdMicros! > caseUsdMicros || inputTokens > corpus.maxInputTokens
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
      let budgetSnapshot: QualificationBudgetUsageSnapshot | undefined;
      let operatorSegments: QualificationChildResult['operatorSegments'];
      if (lines.length) {
        try {
          const events = lines.map(line => JSON.parse(line) as Record<string, unknown>);
          const summaries = events.filter(event => event.event === 'CASE_SUMMARY');
          const snapshots = events.filter(event => event.event === 'BUDGET_SNAPSHOT');
          if (manifest.qualificationProvider === 'DEEPSEEK') {
            const segments = z.array(deepseekSegmentSchema).max(12).safeParse(events.filter(event => event.event === 'OPERATOR_SEGMENT'));
            if (segments.success) operatorSegments = segments.data;
          }
          if (summaries.length === 1) {
            const { event: _event, ...value } = summaries[0];
            summary = parseQualificationCaseSummary(value, Boolean(manifest.wpR4Study));
          }
          if (snapshots.length === 1) {
          budgetSnapshot = parseQualificationBudgetUsageSnapshot(snapshots[0].snapshot,
            Boolean(manifest.openRouterRoute || manifest.scope !== undefined && manifest.authorizationRef !== undefined));
          }
        } catch { /* The coordinator treats malformed or absent final proof as a stop. */ }
      }
      resolve({ exitCode: code, ...(summary ? { summary } : {}), ...(budgetSnapshot ? { budgetSnapshot } : {}),
        ...(operatorSegments ? { operatorSegments } : {}) });
    });
    child.stdin!.end(stageInput(manifest));
  });
}
