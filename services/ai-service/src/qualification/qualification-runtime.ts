import { z } from 'zod';
import { deriveAgentTaskId, serviceBodyHash } from '@lms/nestjs-common';
import { createCompanionConversationRequestSchema, createCompanionTextTurnRequestSchema, startOperatorTaskInputSchema,
  type CompanionContextRef } from '@lms/types';
import { QualificationCallBudget, QUALIFICATION_CALL_BUDGET, type QualificationBudgetUsageSnapshot } from '../capabilities/qualification-call-budget.js';
import { groqBenchmarkWorkloads } from './groq-benchmark.js';

const wpR4BudgetSnapshotSchema = z.object({
  calls: z.number().int().min(0).max(180),
  countTokensCalls: z.number().int().min(0).max(180),
  generateCalls: z.number().int().min(0).max(180),
  inputTokens: z.number().int().min(0).max(Number.MAX_SAFE_INTEGER),
  outputTokens: z.number().int().min(0).max(Number.MAX_SAFE_INTEGER),
  usdMicros: z.number().int().min(0).max(Number.MAX_SAFE_INTEGER),
  reserved: z.object({
    inputTokens: z.number().int().min(0).max(Number.MAX_SAFE_INTEGER),
    outputTokens: z.number().int().min(0).max(Number.MAX_SAFE_INTEGER),
    usdMicros: z.number().int().min(0).max(Number.MAX_SAFE_INTEGER),
  }).strict(),
  seenRequestPhases: z.array(z.string().min(1).max(200)).max(500),
  windowDeadlineMs: z.number().int().min(0).max(Number.MAX_SAFE_INTEGER).optional(),
  providerPhaseCalls: z.object({ geminiCountTokensCalls: z.number().int().min(0).max(180),
    geminiGenerateCalls: z.number().int().min(0).max(180), openRouterGenerateCalls: z.number().int().min(0).max(180),
    groqGenerateCalls: z.number().int().min(0).max(180).optional(),
    deepseekGenerateCalls: z.number().int().min(0).max(180).optional() }).strict().optional(),
  openRouterCostAnomaly: z.boolean().optional(),
  freeProviderCostAnomaly: z.boolean().optional(),
}).strict();

export function parseQualificationBudgetUsageSnapshot(value: unknown, requireOpenRouter = false): QualificationBudgetUsageSnapshot {
  const parsed = wpR4BudgetSnapshotSchema.safeParse(value);
  if (!parsed.success || requireOpenRouter && (!parsed.data?.providerPhaseCalls || parsed.data.openRouterCostAnomaly === undefined)) {
    throw new TypeError('INVALID_QUALIFICATION_BUDGET_SNAPSHOT');
  }
  return parsed.data;
}

export const QUALIFICATION_ARMS = ['B0', 'P', 'Q', 'PQ'] as const;
export const qualificationArmSchema = z.enum(QUALIFICATION_ARMS);

const uuid = z.string().uuid();
const groqBenchmarkCaseSchema = z.object({ caseId: z.enum(['CHATBOT', 'STRUCTURED', 'AGENT1_TOOL_READ', 'AGENT2', 'RESEARCH_ADVISOR', 'CV_JD', 'ACTION_PREPARATION']),
  repetition: z.union([z.literal(1), z.literal(2)]), model: z.literal('openai/gpt-oss-120b'), requestId: uuid,
  requestHash: z.string().regex(/^[a-f0-9]{64}$/u) }).strict();
const groqBenchmarkSchema = z.object({ campaignId: uuid, actorId: z.string().trim().min(1).max(120), boundAt: z.string().datetime(),
  expiresAt: z.string().datetime(), profileVersion: z.literal('groq-free-v1'), corpusSha256: z.string().regex(/^[a-f0-9]{64}$/u),
  sourceSha256: z.string().regex(/^[a-f0-9]{64}$/u), maxPhysicalCalls: z.union([z.literal(2), z.literal(4), z.literal(14)]),
  maxInputTokens: z.union([z.literal(8_000), z.literal(28_000)]), maxOutputTokens: z.union([z.literal(4_000), z.literal(14_000)]),
  maxUsdMicros: z.literal(0), maxInputTokensPerCall: z.union([z.literal(2_000), z.literal(4_000)]),
  maxOutputTokensPerCall: z.union([z.literal(1_000), z.literal(2_000)]), concurrency: z.literal(1), noRetry: z.literal(true), ownerEffects: z.literal(false),
  cases: z.array(groqBenchmarkCaseSchema).min(2).max(14) }).strict();
function validUtf8(value: unknown): boolean {
  if (typeof value === 'string') return !value.includes('\uFFFD') && Buffer.from(value, 'utf8').toString('utf8') === value;
  return value === null || typeof value !== 'object' || Object.values(value).every(validUtf8);
}
const manifestSchema = z.object({
  version: z.literal(1),
  runId: uuid,
  actorId: z.string().trim().min(1).max(120),
  authorizationRef: z.string().trim().min(1).max(120).optional(),
  mode: z.enum(['CHECK', 'LIVE']),
  scope: z.enum(['OPERATOR_ONLY', 'COMPANION_ONLY']).optional(),
  usdAccountingBasis: z.enum(['ALL_PHASES', 'GENERATION_LEDGER']).optional(),
  ownerApply: z.literal(true).optional(),
  draftOnlyIntegration: z.literal(true).optional(),
  wpR4Study: z.literal(true).optional(),
  qualificationArm: qualificationArmSchema.optional(),
  qualificationProvider: z.enum(['GEMINI', 'OPENROUTER', 'GROQ', 'DEEPSEEK']).optional(),
  deepseekOperatorPricing: z.object({
    inputMicrosPerMillion: z.number().int().positive().max(1_000_000_000),
    outputMicrosPerMillion: z.number().int().positive().max(1_000_000_000),
  }).strict().optional(),
  groqBenchmark: groqBenchmarkSchema.optional(),
  qualificationFault: z.object({ caseId: z.enum(['GEMINI_503_SENT_UNKNOWN', 'GEMINI_429_SENT_UNKNOWN']), lane: z.enum(['COMPANION', 'OPERATOR']),
    stage: z.enum(['companion:0', 'companion:1', 'operator']), requestId: uuid }).strict().optional(),
  freeTierOnly: z.boolean().optional(),
  noRetry: z.boolean().optional(),
  maxDecisionInputTokens: z.number().int().min(1).max(Number.MAX_SAFE_INTEGER).optional(),
  maxDecisionOutputTokens: z.number().int().min(1).max(Number.MAX_SAFE_INTEGER).optional(),
  maxCountTokensCalls: z.number().int().min(1).max(180).optional(),
  maxGenerateCalls: z.number().int().min(1).max(180).optional(),
  maxWindowMs: z.number().int().min(1).max(Number.MAX_SAFE_INTEGER).optional(),
  expiresAt: z.string().datetime({ offset: true }).optional(),
  pinnedRoute: z.object({
    model: z.string().trim().min(1).max(120),
    projectId: z.string().trim().min(1).max(120),
    profileVersion: z.string().trim().min(1).max(120),
  }).strict().optional(),
  publicRoadmapIds: z.array(z.string().min(1).max(120)).min(1).max(20).optional(),
  openRouterRoute: z.object({
    model: z.literal('inclusionai/ling-3.2-flash:free'),
    profileVersion: z.string().trim().min(1).max(120),
    endpoint: z.literal('https://openrouter.ai/api/v1/chat/completions'),
    endpointTag: z.literal('antdigital/fp8'),
    accountAlias: z.string().trim().min(1).max(64),
    quotaWindow: z.object({ id: z.string().trim().min(1).max(120), basis: z.enum(['PROVIDER_SNAPSHOT', 'LOCAL_ALLOWANCE']).optional(),
      startAt: z.string().datetime({ offset: true }),
      endAt: z.string().datetime({ offset: true }), snapshotAt: z.string().datetime({ offset: true }),
      requestsUsed: z.number().int().min(0).max(50), requestsRemaining: z.number().int().min(0).max(50),
      limit: z.number().int().min(1).max(50) }).strict(),
    providerCallLimits: z.object({ geminiCountTokensCalls: z.literal(6), geminiGenerateCalls: z.literal(6),
      openRouterGenerateCalls: z.literal(36) }).strict(),
  }).strict().optional(),
  operatorDialogue: z.object({ replies: z.array(z.object({ requestId: uuid,
    answer: z.string().trim().min(1).max(4000) }).strict()).max(3),
  changedGoal: z.object({ requestId: uuid, text: z.string().trim().min(1).max(4000) }).strict().optional() }).strict().optional(),
  draftCancel: z.object({ requestId: uuid }).strict().optional(),
  admissions: z.object({
    operator: startOperatorTaskInputSchema.refine(input => input.kind === 'GOAL_TO_SKILLS').optional(),
    conversation: createCompanionConversationRequestSchema.optional(),
    companion: z.tuple([createCompanionTextTurnRequestSchema, createCompanionTextTurnRequestSchema]).optional(),
  }).strict().optional(),
  requestIds: z.object({
    conversationCreate: uuid,
    companion: z.tuple([uuid, uuid]),
    operator: uuid,
  }).strict(),
  resources: z.object({ conversationId: uuid.optional(), turnIds: z.array(uuid).min(1).max(2).optional(), taskId: uuid.optional() })
    .strict().optional(),
  limits: z.object({
    maxPhysicalCalls: z.number().int().min(1).max(72),
    maxOperatorCalls: z.number().int().min(1).max(6),
    maxOperatorTools: z.number().int().min(1).max(8),
    maxCompanionGenerationsPerTurn: z.number().int().min(1).max(3),
  }).strict(),
  allowance: z.object({ id: z.string().trim().min(1).max(120), maxPhysicalCalls: z.number().int().min(1).max(72),
    maxInputTokens: z.number().int().min(1).max(Number.MAX_SAFE_INTEGER).optional(),
    maxOutputTokens: z.number().int().min(1).max(Number.MAX_SAFE_INTEGER).optional(),
    maxUsdMicros: z.number().int().min(0).max(Number.MAX_SAFE_INTEGER).optional() }).strict().optional(),
}).strict().superRefine((manifest, ctx) => {
  if (manifest.openRouterRoute) {
    const window = manifest.openRouterRoute.quotaWindow;
    const start = Date.parse(window.startAt); const end = Date.parse(window.endAt); const snapshot = Date.parse(window.snapshotAt);
    const localAllowance = window.basis === 'LOCAL_ALLOWANCE';
    if (end <= start || end - start > 45 * 60_000 || snapshot < start || snapshot > Date.now()
      || !localAllowance && Date.now() - snapshot > 10 * 60_000
      || localAllowance && (window.requestsUsed !== 0 || window.requestsRemaining !== window.limit || window.limit > 36
        || window.snapshotAt !== window.startAt)
      || Date.now() >= end || window.requestsUsed + window.requestsRemaining !== window.limit) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['openRouterRoute', 'quotaWindow'], message: 'INVALID_OPENROUTER_QUOTA_WINDOW' });
    }
  }
  const inputs = manifest.admissions;
  const ids = [manifest.requestIds.conversationCreate, ...manifest.requestIds.companion, manifest.requestIds.operator,
    ...(manifest.operatorDialogue?.replies.map(reply => reply.requestId) ?? []),
    ...(manifest.operatorDialogue?.changedGoal ? [manifest.operatorDialogue.changedGoal.requestId] : []),
    ...(manifest.draftCancel ? [manifest.draftCancel.requestId] : []),
  ];
  const companionOnly = manifest.scope === 'COMPANION_ONLY';
  const operatorOnly = manifest.scope === 'OPERATOR_ONLY';
  if (manifest.qualificationProvider === 'DEEPSEEK') {
    const operator = inputs?.operator;
    const allowance = manifest.allowance;
    const deadline = Date.parse(manifest.expiresAt ?? '');
    if (manifest.mode !== 'LIVE' || !operatorOnly || !manifest.authorizationRef || !manifest.deepseekOperatorPricing
      || manifest.usdAccountingBasis !== 'GENERATION_LEDGER' || manifest.pinnedRoute?.model !== 'deepseek-v4-flash'
      || !manifest.pinnedRoute || !manifest.pinnedRoute.profileVersion.startsWith('deepseek-v1@')
      || !manifest.noRetry || manifest.freeTierOnly || manifest.ownerApply || manifest.wpR4Study || manifest.qualificationArm || manifest.draftCancel
      || manifest.groqBenchmark || manifest.openRouterRoute || manifest.qualificationFault
      || !manifest.operatorDialogue || !manifest.publicRoadmapIds
      || !Number.isFinite(deadline) || deadline <= Date.now() || deadline - Date.now() > 45 * 60_000
      || !allowance?.maxUsdMicros || !allowance.maxInputTokens || !allowance.maxOutputTokens
      || !manifest.maxGenerateCalls || !manifest.maxDecisionInputTokens || !manifest.maxDecisionOutputTokens
      || Math.min(manifest.limits.maxPhysicalCalls, allowance.maxPhysicalCalls, manifest.maxGenerateCalls) > 12
      || manifest.resources?.taskId !== deriveAgentTaskId(manifest.actorId, manifest.requestIds.operator)
      || operator?.kind !== 'GOAL_TO_SKILLS' || operator.append || operator.backupConsent
      || operator.consent.termsVersion !== 'deepseek-authorized-processing-v1'
      || operator.consent.profileVersion !== manifest.pinnedRoute?.profileVersion || operator.selectedSkillRoadmapIds?.length) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'INVALID_AI_DEEPSEEK_OPERATOR_SCOPE' });
    }
  } else if (manifest.deepseekOperatorPricing) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'INVALID_AI_DEEPSEEK_OPERATOR_SCOPE' });
  }
  const publicContextOnly = (input: z.infer<typeof createCompanionTextTurnRequestSchema>) =>
    !input.contextRefs?.some((ref: CompanionContextRef) => ref.kind === 'MY_ROADMAP' || ref.kind === 'LESSON');
  const backupConsentPresent = companionOnly
    ? inputs?.companion?.every(input => input.backupConsent !== undefined) === true
    : operatorOnly ? inputs?.operator?.kind === 'GOAL_TO_SKILLS' && inputs.operator.backupConsent !== undefined : false;
  const directOpenRouterInvalid = manifest.qualificationProvider === 'OPENROUTER' && (
    manifest.mode !== 'LIVE' || !manifest.openRouterRoute || !manifest.scope || !backupConsentPresent
    || manifest.ownerApply === true || manifest.draftOnlyIntegration === true || manifest.draftCancel !== undefined
    || manifest.operatorDialogue?.changedGoal !== undefined
    || manifest.operatorDialogue && manifest.operatorDialogue.replies.length !== 1
    || operatorOnly && !manifest.operatorDialogue && manifest.limits.maxOperatorCalls !== 1
    || operatorOnly && manifest.operatorDialogue && manifest.limits.maxOperatorCalls < 3
    || companionOnly && manifest.resources !== undefined
      && (!manifest.resources.conversationId || manifest.resources.turnIds?.length !== 2)
    || operatorOnly && manifest.resources?.taskId !== deriveAgentTaskId(manifest.actorId, manifest.requestIds.operator)
  );
  const fault = manifest.qualificationFault;
  const qualificationFaultInvalid = fault !== undefined && (
    manifest.mode !== 'LIVE' || !manifest.openRouterRoute || !manifest.pinnedRoute
    || fault.lane === 'OPERATOR' && fault.requestId !== manifest.requestIds.operator
    || fault.lane === 'COMPANION' && fault.requestId !== manifest.requestIds.companion[fault.stage === 'companion:0' ? 0 : 1]
    || manifest.qualificationProvider === 'OPENROUTER' || manifest.ownerApply === true
    || manifest.draftOnlyIntegration === true || manifest.draftCancel !== undefined
    || manifest.operatorDialogue?.changedGoal !== undefined
    || manifest.operatorDialogue && manifest.operatorDialogue.replies.length !== 1
    || fault.lane === 'OPERATOR' && (fault.stage !== 'operator' || !operatorOnly || !manifest.resources?.taskId
      || manifest.resources.taskId !== deriveAgentTaskId(manifest.actorId, manifest.requestIds.operator)
      || !backupConsentPresent || manifest.limits.maxOperatorCalls < (manifest.operatorDialogue ? 4 : 2))
    || fault.lane === 'COMPANION' && (fault.stage === 'operator' || !companionOnly || !manifest.resources?.conversationId
      || manifest.resources.turnIds?.length !== 2
      || manifest.admissions?.companion?.[fault.stage === 'companion:0' ? 0 : 1]?.backupConsent === undefined)
  );
  const maxInputCap = manifest.openRouterRoute ? 24_000 : companionOnly || !manifest.scope ? 12_000 : 5_000;
  const maxOutputCap = manifest.openRouterRoute ? 3_000 : companionOnly || !manifest.scope ? 3_000 : 1_000;
  const corpusBound = manifest.mode === 'LIVE' && manifest.scope !== undefined && manifest.authorizationRef !== undefined;
  const groq = manifest.groqBenchmark;
  const groqBenchmarkInvalid = groq !== undefined && (
    manifest.mode !== 'LIVE' || manifest.runId !== groq.campaignId || manifest.actorId !== groq.actorId
    || manifest.scope !== undefined || manifest.ownerApply === true || manifest.draftOnlyIntegration === true
    || manifest.qualificationProvider !== 'GROQ' || manifest.freeTierOnly !== true || manifest.noRetry !== true
    || manifest.usdAccountingBasis !== 'GENERATION_LEDGER' || manifest.expiresAt !== groq.expiresAt
    || manifest.allowance?.maxUsdMicros !== 0
    || manifest.maxWindowMs !== 45 * 60_000 || manifest.maxGenerateCalls !== groq.maxPhysicalCalls || manifest.maxCountTokensCalls !== undefined
    || manifest.maxDecisionInputTokens !== groq.maxInputTokensPerCall || manifest.maxDecisionOutputTokens !== groq.maxOutputTokensPerCall
    || groq.maxInputTokensPerCall !== (groq.maxPhysicalCalls === 2 ? 4_000 : 2_000)
    || groq.maxOutputTokensPerCall !== (groq.maxPhysicalCalls === 2 ? 2_000 : 1_000)
    || manifest.limits.maxPhysicalCalls !== groq.maxPhysicalCalls || manifest.allowance?.id !== groq.campaignId
    || manifest.allowance.maxPhysicalCalls !== groq.maxPhysicalCalls || manifest.allowance.maxInputTokens !== groq.maxInputTokens
    || manifest.allowance.maxOutputTokens !== groq.maxOutputTokens || groq.cases.length !== groq.maxPhysicalCalls
    || groq.maxInputTokens !== groq.maxPhysicalCalls * groq.maxInputTokensPerCall
    || groq.maxOutputTokens !== groq.maxPhysicalCalls * groq.maxOutputTokensPerCall
    || groq.cases.some((entry, index) => entry.caseId !== groqBenchmarkWorkloads(groq.maxPhysicalCalls)[Math.floor(index / 2)]?.id
      || entry.repetition !== index % 2 + 1 || Object.values(manifest.requestIds).flat().includes(entry.requestId))
    || new Set(groq.cases.map(entry => entry.requestId)).size !== groq.maxPhysicalCalls
  );
  const wpR4Invalid = manifest.wpR4Study ? (
    Boolean(manifest.ownerApply)
    || manifest.scope !== 'OPERATOR_ONLY'
    || manifest.qualificationArm === undefined
    || manifest.freeTierOnly !== true
    || manifest.noRetry !== true
    || manifest.usdAccountingBasis !== 'ALL_PHASES'
    || manifest.limits.maxPhysicalCalls > 72
    || manifest.limits.maxOperatorCalls > 2
    || manifest.limits.maxOperatorTools > 8
    || manifest.limits.maxCompanionGenerationsPerTurn !== 1
    || manifest.maxCountTokensCalls === undefined || manifest.maxCountTokensCalls > 36
    || manifest.maxGenerateCalls === undefined || manifest.maxGenerateCalls > 36
    || manifest.maxDecisionInputTokens === undefined || manifest.maxDecisionInputTokens > 5_000
    || manifest.maxDecisionOutputTokens === undefined || manifest.maxDecisionOutputTokens > 1_000
    || manifest.maxWindowMs === undefined || manifest.maxWindowMs > 45 * 60_000
    || manifest.expiresAt === undefined || Number.isNaN(Date.parse(manifest.expiresAt))
    || manifest.pinnedRoute === undefined && manifest.openRouterRoute === undefined
    || Boolean(manifest.allowance && (
      manifest.allowance.maxPhysicalCalls > 72
      || (manifest.allowance.maxInputTokens ?? 180_001) > 180_000
      || (manifest.allowance.maxOutputTokens ?? 36_001) > 36_000
      || (manifest.allowance.maxUsdMicros ?? 1_000_001) > 1_000_000
      || (manifest.mode === 'LIVE' && (
        manifest.allowance.maxInputTokens === undefined
        || manifest.allowance.maxOutputTokens === undefined
        || manifest.allowance.maxUsdMicros === undefined
      ))
    ))
  ) : (
    (!manifest.openRouterRoute && !corpusBound && !groq && manifest.limits.maxPhysicalCalls > 12)
      || (manifest.openRouterRoute && (manifest.authorizationRef === undefined || manifest.scope === undefined || manifest.limits.maxPhysicalCalls > 48
      || (manifest.allowance?.maxPhysicalCalls ?? 49) > 48 || manifest.maxGenerateCalls === undefined || manifest.maxGenerateCalls > 42
      || manifest.maxCountTokensCalls === undefined || manifest.maxCountTokensCalls > 6 || (manifest.maxDecisionInputTokens ?? 24_001) > 24_000
      || (manifest.maxDecisionOutputTokens ?? 3_001) > 3_000 || (manifest.allowance?.maxInputTokens ?? 1_008_001) > 1_008_000
      || (manifest.allowance?.maxOutputTokens ?? 126_001) > 126_000))
    || (!manifest.openRouterRoute && !corpusBound && !groq && (manifest.allowance?.maxPhysicalCalls ?? 0) > 12)
    || manifest.freeTierOnly === false
    || manifest.noRetry === false
      || (manifest.maxCountTokensCalls !== undefined && manifest.maxCountTokensCalls > (corpusBound ? 48 : 12))
      || (!manifest.openRouterRoute && !corpusBound && !groq && manifest.maxGenerateCalls !== undefined && manifest.maxGenerateCalls > 12)
    || (manifest.maxDecisionInputTokens !== undefined && manifest.maxDecisionInputTokens > maxInputCap)
    || (manifest.maxDecisionOutputTokens !== undefined && manifest.maxDecisionOutputTokens > maxOutputCap)
    || (manifest.maxWindowMs !== undefined && manifest.maxWindowMs > 45 * 60_000)
    || (manifest.expiresAt !== undefined && Number.isNaN(Date.parse(manifest.expiresAt)))
  );
  if (wpR4Invalid || directOpenRouterInvalid || qualificationFaultInvalid || groqBenchmarkInvalid
    || manifest.allowance?.maxUsdMicros === 0 && !manifest.groqBenchmark
    || manifest.publicRoadmapIds && !operatorOnly
    || manifest.ownerApply && (manifest.mode !== 'LIVE' || manifest.scope !== 'OPERATOR_ONLY' || !manifest.operatorDialogue
      || manifest.resources?.taskId !== deriveAgentTaskId(manifest.actorId, manifest.requestIds.operator))
    || manifest.draftCancel && (manifest.mode !== 'LIVE' && !(manifest.mode === 'CHECK' && manifest.draftOnlyIntegration)
      || !operatorOnly || !manifest.operatorDialogue || manifest.ownerApply
      || manifest.resources?.taskId !== deriveAgentTaskId(manifest.actorId, manifest.requestIds.operator))
    || manifest.draftOnlyIntegration && (manifest.mode !== 'CHECK' || !operatorOnly || manifest.ownerApply
      || !manifest.operatorDialogue || !manifest.draftCancel || manifest.allowance !== undefined
      || manifest.resources?.taskId !== deriveAgentTaskId(manifest.actorId, manifest.requestIds.operator)
      || !inputs?.operator || inputs.conversation !== undefined || inputs.companion !== undefined
      || manifest.resources?.conversationId !== undefined || manifest.resources?.turnIds !== undefined)
    || companionOnly && (manifest.operatorDialogue || manifest.draftCancel || manifest.ownerApply)
    || manifest.operatorDialogue && (manifest.scope !== 'OPERATOR_ONLY' || !validUtf8(manifest.operatorDialogue))
    || !manifest.operatorDialogue && !companionOnly && !manifest.wpR4Study && !groq
      && manifest.qualificationProvider !== 'OPENROUTER' && !manifest.qualificationFault
      && (manifest.limits.maxOperatorCalls !== 1 || manifest.limits.maxPhysicalCalls > 6 || (manifest.allowance?.maxPhysicalCalls ?? 0) > 6)
    || manifest.limits.maxCompanionGenerationsPerTurn > 1 && !companionOnly
    || new Set(ids).size !== ids.length || inputs && (inputs.operator && inputs.operator.requestId !== manifest.requestIds.operator
    || inputs.conversation && inputs.conversation.requestId !== manifest.requestIds.conversationCreate
    || inputs.companion?.some((input, index) => input.requestId !== manifest.requestIds.companion[index])
    || inputs.companion?.some(input => !publicContextOnly(input))
    || operatorOnly && inputs && (inputs.conversation || inputs.companion || !inputs.operator)
    || companionOnly && (!inputs || inputs.operator || !inputs.conversation || !inputs.companion)
    || !manifest.scope && (!inputs.operator || !inputs.conversation || !inputs.companion)
    || !validUtf8(inputs))) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'INVALID_AI_QUALIFICATION_MANIFEST' });
  }
  if (manifest.mode === 'LIVE' && !manifest.allowance) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'AI_QUALIFICATION_LIVE_ALLOWANCE_REQUIRED' });
  }
  if (manifest.mode === 'LIVE' && manifest.allowance && manifest.allowance.maxPhysicalCalls > manifest.limits.maxPhysicalCalls) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'INVALID_AI_QUALIFICATION_MANIFEST' });
  }
});

export type QualificationManifest = z.infer<typeof manifestSchema>;
export type AiQualificationRuntimeConfig = {
  manifest: QualificationManifest;
  budget: QualificationCallBudget;
  mode: QualificationManifest['mode'];
};
export const AI_QUALIFICATION_RUNTIME = Symbol('AI_QUALIFICATION_RUNTIME');
export { QUALIFICATION_CALL_BUDGET };

export function parseQualificationManifest(raw: string): QualificationManifest {
  try {
    const value = JSON.parse(raw) as unknown;
    if (typeof value === 'object' && value !== null && !Array.isArray(value)) {
      const candidate = value as Record<string, unknown>;
      if (candidate.mode === 'LIVE' && !candidate.allowance) throw new TypeError('AI_QUALIFICATION_LIVE_ALLOWANCE_REQUIRED');
    }
    const parsed = manifestSchema.safeParse(value);
    if (!parsed.success) {
      if (parsed.error.issues.some(issue => issue.message === 'AI_QUALIFICATION_LIVE_ALLOWANCE_REQUIRED')) {
        throw new TypeError('AI_QUALIFICATION_LIVE_ALLOWANCE_REQUIRED');
      }
      throw new TypeError('INVALID_AI_QUALIFICATION_MANIFEST');
    }
    return parsed.data;
  } catch (error) {
    if (error instanceof TypeError && ['AI_QUALIFICATION_LIVE_ALLOWANCE_REQUIRED', 'INVALID_AI_QUALIFICATION_MANIFEST'].includes(error.message)) throw error;
    throw new TypeError('INVALID_AI_QUALIFICATION_MANIFEST');
  }
}

export function qualificationContextMatches(actual: unknown, expected: unknown): boolean {
  try { return serviceBodyHash(actual) === serviceBodyHash(expected); }
  catch { return false; }
}

export function resolveQualificationCommand(argv: readonly string[], manifest: QualificationManifest): { mode: QualificationManifest['mode'] } {
  if (argv.length !== 1 || argv[0] !== '--check' && argv[0] !== '--live') throw new TypeError('INVALID_AI_QUALIFICATION_COMMAND');
  const mode = argv[0] === '--check' ? 'CHECK' : 'LIVE';
  if (manifest.mode !== mode) throw new TypeError('AI_QUALIFICATION_MODE_MISMATCH');
  if (mode === 'LIVE' && !manifest.allowance) throw new TypeError('AI_QUALIFICATION_LIVE_ALLOWANCE_REQUIRED');
  return { mode };
}

let approvedDeepSeekManifestHash: string | undefined;
export function bindApprovedDeepSeekOperatorChild(manifest: QualificationManifest): void {
  if (approvedDeepSeekManifestHash || manifest.qualificationProvider !== 'DEEPSEEK') {
    throw new TypeError('DEEPSEEK_OPERATOR_SUPERVISOR_REQUIRED');
  }
  approvedDeepSeekManifestHash = serviceBodyHash(manifest);
}

export function resolveAiQualificationRuntime(env: NodeJS.ProcessEnv = process.env): AiQualificationRuntimeConfig | undefined {
  const mode = env.AI_QUALIFICATION_MODE;
  if (mode === 'VIBI' && env.NODE_ENV === 'development' && env.NEXEDU_AI_QUALIFICATION_MANIFEST_JSON === undefined) return undefined;
  if (mode === undefined) {
    if (env.NEXEDU_AI_QUALIFICATION_MANIFEST_JSON !== undefined) throw new TypeError('INVALID_AI_QUALIFICATION_RUNTIME');
    return undefined;
  }
  if (env.NODE_ENV !== 'development' || mode !== 'CHECK' && mode !== 'LIVE') throw new TypeError('INVALID_AI_QUALIFICATION_RUNTIME');
  const manifest = parseQualificationManifest(env.NEXEDU_AI_QUALIFICATION_MANIFEST_JSON ?? '');
  if (manifest.mode !== mode) throw new TypeError('AI_QUALIFICATION_MODE_MISMATCH');
  if (manifest.qualificationProvider === 'DEEPSEEK' && (approvedDeepSeekManifestHash !== serviceBodyHash(manifest)
    || env.NEXEDU_AI_DEEPSEEK_OPERATOR_CHILD !== manifest.runId || env.NEXEDU_AI_QUALIFICATION_BUDGET_SNAPSHOT_JSON
    || env.NEXEDU_AI_QUALIFICATION_PARENT_PIPE !== '3' || env.NEXEDU_AI_QUALIFICATION_PARENT_PID !== String(process.ppid)
    || !env.NEXEDU_AI_QUALIFICATION_PARENT_HEARTBEAT_FILE)) {
    throw new TypeError('DEEPSEEK_OPERATOR_SUPERVISOR_REQUIRED');
  }
  if (isOpenRouterExecutionRetired(manifest)) {
    throw new TypeError('OPENROUTER_QUALIFICATION_RETIRED');
  }
  let initialBudgetSnapshot: QualificationBudgetUsageSnapshot | undefined;
  const rawSnapshot = env.NEXEDU_AI_QUALIFICATION_BUDGET_SNAPSHOT_JSON?.trim();
  if (rawSnapshot) {
    const corpusBound = manifest.mode === 'LIVE' && manifest.scope !== undefined && manifest.authorizationRef !== undefined;
    if (!manifest.wpR4Study && !manifest.openRouterRoute && !corpusBound) throw new TypeError('INVALID_AI_QUALIFICATION_RUNTIME');
    let decoded: unknown;
    try { decoded = JSON.parse(rawSnapshot); } catch { throw new TypeError('INVALID_AI_QUALIFICATION_RUNTIME'); }
    try { initialBudgetSnapshot = parseQualificationBudgetUsageSnapshot(decoded,
      Boolean(!manifest.wpR4Study && (manifest.openRouterRoute || manifest.scope !== undefined && manifest.authorizationRef !== undefined))); }
    catch { throw new TypeError('INVALID_AI_QUALIFICATION_RUNTIME'); }
  }
  const manifestExpiresAtMs = manifest.expiresAt !== undefined ? Date.parse(manifest.expiresAt) : undefined;
  const snapshotWindowMs = initialBudgetSnapshot?.windowDeadlineMs;
  const expiresAtMs = manifestExpiresAtMs !== undefined && snapshotWindowMs !== undefined
    ? Math.min(manifestExpiresAtMs, snapshotWindowMs)
    : manifestExpiresAtMs ?? snapshotWindowMs;
  const expired = expiresAtMs !== undefined && Date.now() >= expiresAtMs;
  const limits = { ...manifest.limits, maxPhysicalCalls: Math.min(manifest.limits.maxPhysicalCalls,
    manifest.allowance?.maxPhysicalCalls ?? manifest.limits.maxPhysicalCalls),
  ...(manifest.maxCountTokensCalls !== undefined ? { maxCountTokensCalls: manifest.maxCountTokensCalls } : {}),
  ...(manifest.maxGenerateCalls !== undefined ? { maxGenerateCalls: manifest.maxGenerateCalls } : {}),
  ...(manifest.openRouterRoute ? { maxGeminiCountTokensCalls: manifest.openRouterRoute.providerCallLimits.geminiCountTokensCalls,
    maxGeminiGenerateCalls: manifest.openRouterRoute.providerCallLimits.geminiGenerateCalls,
    maxOpenRouterGenerateCalls: manifest.openRouterRoute.providerCallLimits.openRouterGenerateCalls } : {}),
  ...(manifest.groqBenchmark ? { maxGroqGenerateCalls: manifest.groqBenchmark.maxPhysicalCalls,
    maxInputTokens: manifest.groqBenchmark.maxInputTokens, maxOutputTokens: manifest.groqBenchmark.maxOutputTokens,
    maxUsdMicros: manifest.groqBenchmark.maxUsdMicros } : {}),
  ...(manifest.maxDecisionInputTokens !== undefined ? { maxDecisionInputTokens: manifest.maxDecisionInputTokens } : {}),
  ...(manifest.maxDecisionOutputTokens !== undefined ? { maxDecisionOutputTokens: manifest.maxDecisionOutputTokens } : {}),
  ...(manifest.noRetry !== undefined ? { noRetry: manifest.noRetry } : {}),
  ...(expiresAtMs !== undefined ? { expiresAtMs } : {}),
  ...(manifest.allowance?.maxInputTokens ? { maxInputTokens: manifest.allowance.maxInputTokens } : {}),
  ...(manifest.allowance?.maxOutputTokens ? { maxOutputTokens: manifest.allowance.maxOutputTokens } : {}),
  ...(manifest.allowance?.maxUsdMicros ? { maxUsdMicros: manifest.allowance.maxUsdMicros } : {}) };
  const finiteAllPhasesBounded = Boolean(
    manifest.freeTierOnly === true
    && manifest.noRetry === true
    && (manifest.maxCountTokensCalls !== undefined || manifest.openRouterRoute !== undefined)
    && manifest.maxGenerateCalls !== undefined
    && manifest.maxDecisionInputTokens !== undefined
    && manifest.maxDecisionOutputTokens !== undefined
    && manifest.expiresAt !== undefined
    && (manifest.pinnedRoute !== undefined || manifest.openRouterRoute !== undefined)
    && (manifest.mode !== 'LIVE' || (
      manifest.allowance?.maxInputTokens !== undefined
      && manifest.allowance?.maxOutputTokens !== undefined
      && manifest.allowance?.maxUsdMicros !== undefined
    ))
    && !expired,
  );
  const providerDispatchAllowed = !manifest.draftOnlyIntegration
    && !manifest.ownerApply
    && !expired
    && (manifest.usdAccountingBasis !== 'ALL_PHASES' || finiteAllPhasesBounded);
  return { manifest, mode, budget: new QualificationCallBudget(limits, providerDispatchAllowed, initialBudgetSnapshot) };
}

function isOpenRouterExecutionRetired(manifest: z.infer<typeof manifestSchema>): boolean {
  return manifest.qualificationProvider === 'OPENROUTER' || manifest.openRouterRoute !== undefined;
}
