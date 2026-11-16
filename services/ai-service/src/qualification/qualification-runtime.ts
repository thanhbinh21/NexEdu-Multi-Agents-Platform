import { z } from 'zod';
import { deriveAgentTaskId, serviceBodyHash } from '@lms/nestjs-common';
import { createCompanionConversationRequestSchema, createCompanionTurnRequestSchema, startOperatorTaskInputSchema,
  type CompanionContextRef } from '@lms/types';
import { QualificationCallBudget, QUALIFICATION_CALL_BUDGET, type QualificationBudgetUsageSnapshot } from '../capabilities/qualification-call-budget.js';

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
}).strict();

export const QUALIFICATION_ARMS = ['B0', 'P', 'Q', 'PQ'] as const;
export const qualificationArmSchema = z.enum(QUALIFICATION_ARMS);

const uuid = z.string().uuid();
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
  operatorDialogue: z.object({ replies: z.array(z.object({ requestId: uuid,
    answer: z.string().trim().min(1).max(4000) }).strict()).max(3),
  changedGoal: z.object({ requestId: uuid, text: z.string().trim().min(1).max(4000) }).strict().optional() }).strict().optional(),
  draftCancel: z.object({ requestId: uuid }).strict().optional(),
  admissions: z.object({
    operator: startOperatorTaskInputSchema.refine(input => input.kind === 'GOAL_TO_SKILLS').optional(),
    conversation: createCompanionConversationRequestSchema.optional(),
    companion: z.tuple([createCompanionTurnRequestSchema, createCompanionTurnRequestSchema]).optional(),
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
    maxUsdMicros: z.number().int().min(1).max(Number.MAX_SAFE_INTEGER).optional() }).strict().optional(),
}).strict().superRefine((manifest, ctx) => {
  const inputs = manifest.admissions;
  const ids = [manifest.requestIds.conversationCreate, ...manifest.requestIds.companion, manifest.requestIds.operator,
    ...(manifest.operatorDialogue?.replies.map(reply => reply.requestId) ?? []),
    ...(manifest.operatorDialogue?.changedGoal ? [manifest.operatorDialogue.changedGoal.requestId] : []),
    ...(manifest.draftCancel ? [manifest.draftCancel.requestId] : [])];
  const companionOnly = manifest.scope === 'COMPANION_ONLY';
  const operatorOnly = manifest.scope === 'OPERATOR_ONLY';
  const publicContextOnly = (input: z.infer<typeof createCompanionTurnRequestSchema>) =>
    !input.contextRefs?.some((ref: CompanionContextRef) => ref.kind === 'MY_ROADMAP' || ref.kind === 'LESSON');
  const maxInputCap = companionOnly || !manifest.scope ? 12_000 : 5_000;
  const maxOutputCap = companionOnly || !manifest.scope ? 3_000 : 1_000;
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
    || manifest.pinnedRoute === undefined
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
    manifest.limits.maxPhysicalCalls > 12
    || (manifest.allowance?.maxPhysicalCalls ?? 0) > 12
    || manifest.freeTierOnly === false
    || manifest.noRetry === false
    || (manifest.maxCountTokensCalls !== undefined && manifest.maxCountTokensCalls > 12)
    || (manifest.maxGenerateCalls !== undefined && manifest.maxGenerateCalls > 12)
    || (manifest.maxDecisionInputTokens !== undefined && manifest.maxDecisionInputTokens > maxInputCap)
    || (manifest.maxDecisionOutputTokens !== undefined && manifest.maxDecisionOutputTokens > maxOutputCap)
    || (manifest.maxWindowMs !== undefined && manifest.maxWindowMs > 45 * 60_000)
    || (manifest.expiresAt !== undefined && Number.isNaN(Date.parse(manifest.expiresAt)))
  );
  if (wpR4Invalid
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
    || !manifest.operatorDialogue && !companionOnly && !manifest.wpR4Study && (manifest.limits.maxOperatorCalls !== 1 || manifest.limits.maxPhysicalCalls > 6 || (manifest.allowance?.maxPhysicalCalls ?? 0) > 6)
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

export function resolveAiQualificationRuntime(env: NodeJS.ProcessEnv = process.env): AiQualificationRuntimeConfig | undefined {
  const mode = env.AI_QUALIFICATION_MODE;
  if (mode === undefined) {
    if (env.NEXEDU_AI_QUALIFICATION_MANIFEST_JSON !== undefined) throw new TypeError('INVALID_AI_QUALIFICATION_RUNTIME');
    return undefined;
  }
  if (env.NODE_ENV !== 'development' || mode !== 'CHECK' && mode !== 'LIVE') throw new TypeError('INVALID_AI_QUALIFICATION_RUNTIME');
  const manifest = parseQualificationManifest(env.NEXEDU_AI_QUALIFICATION_MANIFEST_JSON ?? '');
  if (manifest.mode !== mode) throw new TypeError('AI_QUALIFICATION_MODE_MISMATCH');
  let initialBudgetSnapshot: QualificationBudgetUsageSnapshot | undefined;
  const rawSnapshot = env.NEXEDU_AI_QUALIFICATION_BUDGET_SNAPSHOT_JSON?.trim();
  if (rawSnapshot) {
    if (!manifest.wpR4Study) throw new TypeError('INVALID_AI_QUALIFICATION_RUNTIME');
    let decoded: unknown;
    try { decoded = JSON.parse(rawSnapshot); } catch { throw new TypeError('INVALID_AI_QUALIFICATION_RUNTIME'); }
    const parsedSnapshot = wpR4BudgetSnapshotSchema.safeParse(decoded);
    if (!parsedSnapshot.success) throw new TypeError('INVALID_AI_QUALIFICATION_RUNTIME');
    initialBudgetSnapshot = parsedSnapshot.data;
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
    && manifest.maxCountTokensCalls !== undefined
    && manifest.maxGenerateCalls !== undefined
    && manifest.maxDecisionInputTokens !== undefined
    && manifest.maxDecisionOutputTokens !== undefined
    && manifest.expiresAt !== undefined
    && manifest.pinnedRoute !== undefined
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
