import { createHash, randomUUID } from 'node:crypto';
import { Inject, Injectable, Optional, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { z } from 'zod';
import {
  AI_REQUEST_MAX_BYTES, aiCapabilityRequestSchema, aiCapabilitySchema, aiRequestReasonSchema, aiRequestViewSchema,
  companionGenerationInputSchema, companionReadDecisionInputV1Schema,
  backupConsentProfileSchema, RESEARCH_GRAPH_BOUNDS, RESEARCH_GRAPH_V2_BOUNDS, RESEARCH_QUALITY_BOUNDS_V3,
  researchBackupClaimSchema, researchEvidenceV1Schema, researchExecutionJournalV1Schema, researchExecutionJournalV2Schema,
  researchGoalContextPacketV1Schema, researchReportDocumentV1Schema, researchResultV1Schema,
  type AiCapability, type AiCapabilityRequest, type AiRequestReason, type AiRequestView,
  type BackupConsentProfile,
} from '@lms/types';
import { serviceBodyHash } from '@lms/nestjs-common';
import { getCacheClient } from '@lms/cache';
import { Prisma as PrismaRuntime } from '../generated/prisma/index.js';
import type { Prisma } from '../generated/prisma/index.js';
import { PrismaService } from '../infrastructure/prisma/prisma.service.js';
import { AI_POLICY, GROQ_MODEL, HYDROGEN_MODEL, capabilityScope, deriveAgentRoutingRequirements, geminiRoutingEnabled, hydrogenRoutingEnabled, loadAgentRoutingQualification, loadGroqProfile,
  loadDeepSeekServingProfile, loadVibiQualificationProfile, resolveAgentRouting, type AgentRoutingCandidateRequest, type GeminiModel, type GroqModel, type ProviderProfile,
  type VibiModel } from '../agent-core/policies/ai-policy.js';
import { AiProviderInputError, AiProviderRegistry, readGeminiUsage, sanitizeCapabilityProfile,
  type ExtractedProviderResult, type PreparedProviderRequest, type ProviderUsage } from '../infrastructure/llm/provider-registry.js';
import { geminiQuotaPoolKey, geminiQuotaWindow, GeminiQuotaStoreUnavailableError, RedisGeminiQuotaStore,
  type GeminiQuotaCapacityResult, type GeminiQuotaRecovery } from '../infrastructure/llm/gemini-quota.store.js';
import { GeminiProviderError, GeminiProviderTransport, type GeminiErrorCategory } from '../infrastructure/llm/gemini-transport.js';
import { GroqProviderAdapter, GroqProviderError, GroqProviderTransport } from '../infrastructure/llm/groq-provider.js';
import { classifyInferenceFallback, inferenceFallbackV1Schema } from '../infrastructure/llm/inference-fallback.js';
import { QualificationCallBudget, QualificationCallLimitError, QUALIFICATION_CALL_BUDGET } from './qualification-call-budget.js';
import { operatorSystemPromptForArm, type QualificationArm } from '../agent-core/tools/operator-provider-protocol.js';
import { AI_QUALIFICATION_RUNTIME, type AiQualificationRuntimeConfig } from '../qualification/qualification-runtime.js';
import { authorizeVibiQualificationCase, loadVibiQualificationGrant, type VibiQualificationGrant } from '../qualification/vibi-qualification.js';
import { loadVibiResearchTaskAuthorization, type VibiResearchTaskAuthorization } from '../qualification/vibi-research-authorization.js';
import { developmentSession, reconcileDevelopmentSession } from '../agent-core/policies/development-session.js';
import { allowsDemoDispatch, browserLiveSession, recordBrowserLiveBinding, researchDemoGrant, withinDemoBudget,
  type ResearchDemoGrant } from '../qualification/browser-live-session.js';
import {
  isAllowRecordActiveForGrant, readResearchStudyAllowRecord, researchStudyGrant,
  researchStudyLogicalInputHash, type ResearchStudyGrant,
} from '../qualification/research-study-grant.js';
import type { ResearchStudyCase } from '../qualification/research-study.js';
import {
  canonicalHash, checkResearchStudyCaptureSink, computeCaptureReplayable, resolveAuthorizedCaptureDir,
  studyCaptureAllowsSnapshots, studyCaptureAllowsSources, writeResearchStudyCapture,
} from '../qualification/research-study-capture.js';
import { isResearchEvidenceProviderExportable, isExtendedPublishersEnabled, matchApprovedPublisherUrl,
  PUBLISHER_INDEX_POLICY_VERSION } from '../learning-research/publisher-manifest.js';
import { assessResearchGoalCoverage, selectResearchContextForGoals } from '../learning-research/research-quality.js';
import { getResearchFinalizationSuffixReserve, resolveResearchExecutionBounds, ResearchExecutionBoundsError,
  type ResearchQualityExecutionBounds } from '../learning-research/research-execution-bounds.js';
import {
  evaluateResearchExecutionSessionAndWindow,
  RESEARCH_MODEL_DISPATCH_MAX_AGE_MS,
  resolveCurrentResearchExecutionSessionId,
} from '../learning-research/research-execution-session.js';
import { resolveAiProcessRole } from '../process-role.js';
import { AiGovernanceService, governanceFeatureFor, type GovernanceFeature } from './ai-governance.service.js';
import { AgentAccountClient } from '../integrations/auth/agent-account.client.js';

const RESULT_TTL_MS = 60 * 60_000;
const PROVIDER_SETTLEMENT_RESERVE_MS = 2_000;
const GROQ_QUALIFICATION_CALLER = 'ai-qualification';
const VIBI_QUALIFICATION_CALLER = 'ai-vibi-qualification';
const groqQualificationInput = z.object({
  workload: z.string().min(1).max(80),
  system: z.string().min(1).max(2_000),
  prompt: z.string().min(1).max(2_000),
  evidence: z.unknown().optional(),
  tools: z.array(z.object({ name: z.string().regex(/^[a-zA-Z0-9_-]{1,64}$/u), description: z.string().min(1),
    parameters: z.record(z.string(), z.unknown()) }).strict()).min(1).max(5).optional(),
  outputSchema: z.record(z.string(), z.unknown()).optional(),
}).strict().refine(input => !(input.tools && input.outputSchema));
export const AI_CLOCK = Symbol('AI_CLOCK');
const BUSINESS_CODES: Record<string, { statusCode: number; message: string }> = {
  INVALID_INPUT: { statusCode: 400, message: 'Yêu cầu AI chưa đúng định dạng.' },
  FORBIDDEN: { statusCode: 403, message: 'Dịch vụ chưa được cấp quyền cho yêu cầu này.' },
  CONSENT_STALE: { statusCode: 409, message: 'Thông tin đồng ý AI đã thay đổi. Vui lòng tải lại trước khi tiếp tục.' },
  REQUEST_MISMATCH: { statusCode: 409, message: 'Mã yêu cầu đã được dùng cho nội dung khác.' },
  NOT_FOUND: { statusCode: 404, message: 'Không tìm thấy yêu cầu AI.' },
  QUOTA_EXCEEDED: { statusCode: 429, message: 'AI hiện tạm thời không khả dụng. Vui lòng thử lại sau.' },
  UNAVAILABLE: { statusCode: 503, message: 'AI hiện tạm thời không khả dụng. Vui lòng thử lại sau.' },
  AI_FEATURE_DISABLED: { statusCode: 503, message: 'Tính năng AI này đang tạm ngưng. Vui lòng thử lại sau.' },
};

export class AiCapabilityError extends Error {
  readonly statusCode: number;
  readonly messageVi: string;
  constructor(readonly code: keyof typeof BUSINESS_CODES, statusCode?: number) {
    super(code);
    this.name = 'AiCapabilityError';
    this.statusCode = statusCode ?? BUSINESS_CODES[code].statusCode;
    this.messageVi = BUSINESS_CODES[code].message;
  }
}

export type AiProviderFailureDiagnostic = { provider: 'gemini' | 'openrouter' | 'groq' | 'deepseek' | 'vibi'; phase: 'COUNT_TOKENS' | 'GENERATE'; category: string;
  errorOrigin: 'PROVIDER' | 'LOCAL_RUNTIME' | 'NETWORK' | 'ACCOUNTING' | 'AUTHORIZATION' | 'VALIDATION' | 'UNKNOWN'; providerStatus?: number };
export type AiCapabilityPreparation =
  | { status: 'PREPARED'; dispatchCertainty: 'NOT_SENT'; requestId: string; purpose: AiCapability; resource: AiCapabilityRequest['resource'];
      profileVersion: string; model: string; requestBytes: { countTokens: number; generation: number };
      requestHashes?: { countTokens: string; generation: string }; qualificationArm?: QualificationArm; systemPromptHash?: string }
  | { status: 'REJECTED'; code: 'REQUEST_EXISTS' }
  | { status: 'NOT_SENT'; dispatchCertainty?: 'NOT_SENT'; code: AiCapabilityError['code'] };
export type GroqCapacityInspectionResult =
  | {
      ok: true;
      remainingMinuteTokens: number;
      remainingDayTokens: number;
      remainingMinuteRequests: number;
      remainingDayRequests: number;
    }
  | { ok: false; kind: 'REQUEST_TOO_LARGE'; maxWindowTokens: number }
  | { ok: false; kind: 'WAIT_CAPACITY'; dimension: 'COOLDOWN' | 'RPM' | 'TPM' | 'RPD' | 'TPD'; retryAtMs: number }
  | { ok: false; kind: 'UNAVAILABLE'; reason: 'COST_ANOMALY' | 'REDIS_UNAVAILABLE' | 'NOT_CONFIGURED' };

export type EvaluatedCapabilityRoute = {
  provider: 'gemini' | 'groq' | 'deepseek' | 'vibi';
  profile: ProviderProfile;
  capacityState: 'AVAILABLE' | 'WAIT_CAPACITY' | 'UNAVAILABLE';
  reason: string;
  retryAtMs?: number;
  waitDimension?: string;
};

export type CapabilityRouteEvaluation = {
  authorityActive: boolean;
  routes: EvaluatedCapabilityRoute[];
  anyAvailable: boolean;
  earliestWaitRetryAtMs?: number;
  earliestWaitDimension?: string;
};

export type ResearchV2StepSubmissionResult =
  | {
      kind: 'SETTLED';
      view: AiRequestView;
      provider: 'gemini' | 'groq' | 'deepseek' | 'vibi';
      model: string;
      tokenDetails?: { cachedTokens?: number; reasoningTokens?: number };
    }
  | { kind: 'WAIT_CAPACITY'; retryAtMs: number; dimension: string; intentConsumed: boolean }
  | { kind: 'REQUEST_TOO_LARGE'; maxFitTokens: number; reason: string }
  | { kind: 'BLOCKED_UNKNOWN'; requestId: string; reason: string }
  | { kind: 'FAILED'; reason: string };

export type AiUsageProjection = { attemptIds: string[]; reservedUsdMicros: string; actualUsdMicros: string;
  physicalPhases?: { attemptId: string; phase: 'COUNT_TOKENS' | 'GENERATE'; state: 'SENT' | 'UNKNOWN' }[];
  inputTokens?: number; outputTokens?: number; cachedTokens?: number; reasoningTokens?: number; costBasis?: 'REPORTED' | 'ESTIMATED' | 'MISSING';
  generateOutcomeUnknown?: true;
  generateDispatchState: 'NOT_SENT' | 'SENT' | 'UNKNOWN'; dispatchCertainty: 'NOT_SENT' | 'SENT' | 'UNKNOWN'; providerFailure?: AiProviderFailureDiagnostic };

const GEMINI_ERROR_CATEGORIES: readonly GeminiErrorCategory[] = [
  'RATE_LIMIT_EXCEEDED', 'DAILY_QUOTA_EXCEEDED', 'QUOTA_EXCEEDED', 'BAD_REQUEST', 'PRECONDITION_FAILED', 'AUTH_FAILED',
  'TRANSIENT_SERVER_ERROR', 'RESPONSE_TOO_LARGE', 'LOCAL_DEADLINE_EXCEEDED', 'CALLER_ABORTED', 'TASK_LEASE_RENEWAL_FAILED',
  'OWNER_WRITER_RENEWAL_FAILED', 'TRANSPORT_FAILURE', 'MALFORMED_RESPONSE', 'REQUEST_LIMIT_EXCEEDED', 'UNKNOWN',
];

function providerFailureDiagnostic(phase: unknown, outcome: unknown, provider: unknown): AiProviderFailureDiagnostic | undefined {
  if ((phase !== 'COUNT_TOKENS' && phase !== 'GENERATE') || typeof outcome !== 'string') return undefined;
  if (provider === 'gemini' && phase === 'GENERATE' && ['GEMINI_PRE_DISPATCH_PROVIDER_HOLD', 'GEMINI_PRE_DISPATCH_DAILY_QUOTA_EXCEEDED'].includes(outcome)) {
    return { provider, phase, errorOrigin: 'PROVIDER', category: outcome.slice('GEMINI_PRE_DISPATCH_'.length) };
  }
  if (provider === 'openrouter' || provider === 'groq' || provider === 'deepseek' || provider === 'vibi') {
    if (phase !== 'GENERATE') return undefined;
    const match = /^GENERATE_(OPENROUTER|GROQ|DEEPSEEK|VIBI)_([A-Z_]+)_HTTP_(NONE|\d{3})/u.exec(outcome);
    const originValue = /(?:^|\|)ORIGIN=(PROVIDER|LOCAL_RUNTIME|NETWORK|ACCOUNTING|AUTHORIZATION|VALIDATION|UNKNOWN)(?:\||$)/u.exec(outcome)?.[1];
    const errorOrigin: AiProviderFailureDiagnostic['errorOrigin'] | undefined = originValue &&
      ['PROVIDER', 'LOCAL_RUNTIME', 'NETWORK', 'ACCOUNTING', 'AUTHORIZATION', 'VALIDATION', 'UNKNOWN'].includes(originValue)
      ? originValue as AiProviderFailureDiagnostic['errorOrigin'] : undefined;
    const allowed = ['BAD_REQUEST', 'PRECONDITION_FAILED', 'AUTH_FAILED', 'RATE_LIMIT_EXCEEDED', 'TRANSIENT_SERVER_ERROR',
      'RESPONSE_TOO_LARGE', 'LOCAL_DEADLINE_EXCEEDED', 'CALLER_ABORTED', 'TRANSPORT_FAILURE', 'MALFORMED_RESPONSE',
      'REQUEST_LIMIT_EXCEEDED', 'UNKNOWN'];
    if (!match || match[1]?.toLowerCase() !== provider || !allowed.includes(match[2]!) || !errorOrigin) return undefined;
    const status = match[3];
    return { provider, phase, category: match[2]!, errorOrigin,
      ...(status !== 'NONE' && Number(status) >= 100 && Number(status) <= 599 ? { providerStatus: Number(status) } : {}) };
  }
  if (provider !== 'gemini') return undefined;
  const prefix = `${phase}_`;
  if (!outcome.startsWith(prefix)) return undefined;
  const detail = outcome.slice(prefix.length).split('|', 1)[0]!;
  const separator = detail.lastIndexOf('_');
  if (separator < 1) return undefined;
  const category = detail.slice(0, separator) as GeminiErrorCategory;
  if (!GEMINI_ERROR_CATEGORIES.includes(category)) return undefined;
  const status = detail.slice(separator + 1);
  const origin = /(?:^|\|)ORIGIN=(GEMINI|LOCAL_RUNTIME|NETWORK|ACCOUNTING|AUTHORIZATION|VALIDATION|AI_SERVICE)(?:\||$)/u.exec(outcome)?.[1];
  const errorOrigin = origin === 'GEMINI' ? 'PROVIDER' : origin === 'LOCAL_RUNTIME' ? 'LOCAL_RUNTIME'
    : origin === 'NETWORK' ? 'NETWORK' : origin === 'ACCOUNTING' ? 'ACCOUNTING'
      : origin === 'AUTHORIZATION' ? 'AUTHORIZATION' : origin === 'VALIDATION' ? 'VALIDATION' : 'UNKNOWN';
  if (status === 'UNKNOWN') return { provider, phase, category, errorOrigin };
  if (!/^\d{3}$/u.test(status) || Number(status) < 100 || Number(status) > 599 || !origin) return undefined;
  return { provider, phase, category, errorOrigin, providerStatus: Number(status) };
}

type Authority = { generation: number; state: 'ACTIVE' | 'DRAINING' | 'FROZEN'; backgroundTransportLane?: 'IN_MEMORY' | 'KAFKA'; quotaCheckpoint?: unknown };
type PersistedCapabilityOwner = { ownerId: string; requestId: string; revision: number; conversationRequestId?: string;
  conversationId?: string | null; sourcePolicyVersion?: string; profileVersion?: string; termsVersion?: string;
  decisionCount?: number; checkpoint?: unknown; input?: unknown; usageJournal?: unknown; acceptedAt?: Date; conversationCreatedAt?: Date;
  status?: string; kind?: string; currentOperationId?: string | null };
type AttemptPhase = 'COUNT_TOKENS' | 'GENERATE';
type ScopeLimit = { scopeKey: string; limit: bigint | null };
type BudgetReservation = { day: Date; amount: bigint; scopes: ScopeLimit[] };
type CapacityState = 'AVAILABLE' | 'PROJECT_QUOTA_EXCEEDED' | 'PROJECT_PROVIDER_HOLD' | 'PROJECT_UNAVAILABLE' | 'GLOBAL_SPEND_SAFETY' | 'COMMON_UNAVAILABLE';
type SafeStoredResult = {
  payload?: Record<string, unknown>;
  reason?: AiRequestReason;
  usage?: { inputTokens: number; outputTokens: number; cachedTokens?: number; reasoningTokens?: number };
};
type QuotaCheckpointEntry = { pacificDay: string; minuteWindow: number; dayRequests: number; minuteRequests: number;
  minuteTokens: number; source: 'CUTOVER' | 'FRESH_DAY' | 'HOLD' | 'JOURNAL'; generation: number; capturedAt: string;
  exclusiveUseAttestation?: 'PO_EXCLUSIVE_NEXEDU_USAGE' };

function isRecord(value: unknown): value is Record<string, unknown> { return typeof value === 'object' && value !== null && !Array.isArray(value); }

function hasSafeOperatorEditRead(request: AiCapabilityRequest): boolean {
  const input = isRecord(request.input) ? request.input : null;
  const checkpoint = input && isRecord(input.checkpoint) ? input.checkpoint : null;
  const observations = checkpoint && Array.isArray(checkpoint.observations) ? checkpoint.observations : null;
  const sourceRefs = input && Array.isArray(input.sourceRefs) ? input.sourceRefs : null;
  if (!input || !checkpoint || !observations || observations.length < 1 || observations.length > 4 || !sourceRefs || sourceRefs.length !== 1
    || checkpoint.skills !== undefined && (!Array.isArray(checkpoint.skills) || checkpoint.skills.length !== 0)) return false;
  const readRows = observations.filter((row) => isRecord(row) && row.name === 'read_owned_roadmap');
  if (readRows.length !== 1 || observations.some((row) => !isRecord(row)
    || row.name !== 'read_owned_roadmap' && row.name !== 'provider')) return false;
  const row = readRows[0];
  if (!isRecord(row) || row.name !== 'read_owned_roadmap' || !isRecord(row.args) || !isRecord(row.observation)) return false;
  const { args, observation } = row;
  if (Object.keys(args).sort().join('|') !== 'expectedRevision|planId'
    || typeof args.planId !== 'string' || !/^[0-9a-f-]{36}$/iu.test(args.planId)
    || !Number.isSafeInteger(args.expectedRevision) || (args.expectedRevision as number) < 1
    || observation.status !== 'data' || typeof observation.truncated !== 'boolean'
    || !Array.isArray(observation.sourceRefs) || observation.sourceRefs.length !== 1
    || observation.sourceRefs[0] !== `MY_ROADMAP:${args.planId}` || sourceRefs[0] !== `MY_ROADMAP:${args.planId}`
    || !isRecord(observation.data)) return false;
  const data = observation.data;
  if (Object.keys(data).sort().join('|') !== 'complete|kind|omissions|placements|planId|revision'
    || data.kind !== 'OWNED_ROADMAP_EDIT_TARGET' || data.planId !== args.planId
    || data.revision !== args.expectedRevision || !Array.isArray(data.placements) || data.placements.length > 40
    || typeof data.complete !== 'boolean' || typeof data.omissions !== 'number' || !Number.isSafeInteger(data.omissions) || data.omissions < 0
    || observation.truncated !== !data.complete || data.complete && data.omissions !== 0
    || !data.complete && data.omissions < 1) return false;
  for (const placement of data.placements) {
    if (!isRecord(placement) || Object.keys(placement).sort().join('|') !== 'groupId|groupTitle|itemId|itemTitle|order|placementId'
      || !['groupId', 'groupTitle', 'itemId', 'itemTitle', 'placementId'].every(key => typeof placement[key] === 'string')
      || !Number.isSafeInteger(placement.order) || (placement.order as number) < 0) return false;
  }
  const toolSchemas = Array.isArray(input.toolSchemas) ? input.toolSchemas : [];
  const safeControls = ['ask_user', 'reply_to_user', 'stop_operator'];
  const allowedNames = new Set(['prepare_remove_placements', 'prepare_rename_title', 'prepare_reorder_placements',
    ...safeControls]);
  const names = toolSchemas.flatMap(tool => isRecord(tool) && typeof tool.name === 'string' ? [tool.name] : []);
  const editNames = names.filter(name => name.startsWith('prepare_'));
  return names.length === toolSchemas.length && new Set(names).size === names.length
    && safeControls.every(name => names.includes(name))
    && names.every(name => allowedNames.has(name)) && editNames.length <= 3
    && (data.complete || editNames.every(name => name === 'prepare_rename_title'));
}
function isUniqueViolation(error: unknown): boolean { return isRecord(error) && error.code === 'P2002'; }
function inputHashMatches(input: unknown, hash: string): boolean {
  try { return serviceBodyHash(input) === hash; } catch { return false; }
}

type DispatchCertainty = 'NOT_SENT' | 'SENT' | 'UNKNOWN';

function attemptDispatchCertainty(attempt: { dispatchState?: string; outcome?: unknown }): DispatchCertainty {
  if (typeof attempt.outcome === 'string') {
    const diagnostic = /(?:^|\|)CERTAINTY=(NOT_SENT|SENT|UNKNOWN)(?:\||$)/u.exec(attempt.outcome)?.[1];
    if (diagnostic === 'NOT_SENT' || diagnostic === 'SENT' || diagnostic === 'UNKNOWN') return diagnostic;
  }
  return attempt.dispatchState === 'SETTLED' ? 'SENT'
    : attempt.dispatchState === 'UNKNOWN' || attempt.dispatchState === 'DISPATCHING' ? 'UNKNOWN' : 'NOT_SENT';
}

function aggregateDispatchCertainty(attempts: readonly { dispatchState?: string; outcome?: unknown }[]): DispatchCertainty {
  const states = attempts.map(attemptDispatchCertainty);
  return states.includes('UNKNOWN') ? 'UNKNOWN' : states.includes('SENT') ? 'SENT' : 'NOT_SENT';
}
function safeTraceId(value: unknown): string | undefined {
  return typeof value === 'string' && /^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/u.test(value) ? value : undefined;
}
function capabilityRequestId(seed: string): string {
  const digest = createHash('sha256').update(seed).digest().subarray(0, 16);
  digest[6] = (digest[6]! & 0x0f) | 0x80;
  digest[8] = (digest[8]! & 0x3f) | 0x80;
  const hex = digest.toString('hex');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}
export function requestPayloadHash(request: AiCapabilityRequest, routingPolicyVersion?: string): string {
  const provenance = { ...request.provenance };
  delete provenance.traceId;
  const payload = { purpose: request.purpose, resource: request.resource ?? null, provenance,
    ...(request.operation === 'ROADMAP_GENERATION' ? { operation: request.operation } : {}),
    inputHash: request.inputHash, inputSchema: request.inputSchema, dataPolicy: request.dataPolicy,
    consent: request.consent, input: request.input, options: request.options,
    ...(request.backupConsent ? { backupConsent: request.backupConsent } : {}) };
  // Historical requests retain their original hash when routing metadata is absent.
  return serviceBodyHash(request.routingRequirements ? { ...payload, routingRequirements: request.routingRequirements,
    ...(request.routingQualificationV1 ? { routingQualificationV1: request.routingQualificationV1 } : {}),
    routingPolicyVersion: routingPolicyVersion ?? resolveAgentRouting(request.routingRequirements).policyVersion } : payload);
}
function safeResourceRef(resource: AiCapabilityRequest['resource'], actorHash?: string): string | null {
  if (!resource) return null;
  const idHash = createHash('sha256').update(resource.id).digest('hex');
  return `${resource.kind}:${idHash}${resource.revision ? `:${resource.revision}` : ''}${actorHash ? `:actor-${actorHash}` : ''}`;
}
function resourceScope(resourceRef: string | null, capability: AiCapability, version: string, actorDailyLimit: bigint): { key: string; limit: bigint } | undefined {
  if (!resourceRef) return undefined;
  const [kind, hash] = resourceRef.split(':');
  if (!kind || !hash) return undefined;
  if (capability === 'career-intelligence' && kind === 'CAREER_PROFILE') return { key: `actor:${hash}:${version}`, limit: actorDailyLimit };
  if (capability === 'operator-decision' && kind === 'OPERATOR_TASK') return { key: `task:${hash}:${version}`, limit: actorDailyLimit };
  if (capability === 'companion-text' && kind === 'COMPANION_TURN') return { key: `turn:${hash}:${version}`, limit: actorDailyLimit };
  if (capability === 'research-text' && kind === 'RESEARCH_TASK') return { key: `research:${hash}:${version}`, limit: actorDailyLimit };
  return undefined;
}
function utcDay(at: Date): Date { return new Date(Date.UTC(at.getUTCFullYear(), at.getUTCMonth(), at.getUTCDate())); }
function ceilMicros(tokens: number, microsPerMillion: bigint): bigint {
  return (BigInt(tokens) * microsPerMillion + 999_999n) / 1_000_000n;
}
function reserveMicros(profile: ProviderProfile, countedTokens: number, maxOutputTokens: number): bigint {
  if (profile.pricing.requestMicros > 0n) return profile.pricing.requestMicros;
  return ceilMicros(countedTokens, profile.pricing.inputMicrosPerMillion)
    + ceilMicros(maxOutputTokens, profile.pricing.outputMicrosPerMillion);
}
function geminiStructuredInputHeadroom(profile: ProviderProfile, prepared: PreparedProviderRequest): number {
  if (profile.provider !== 'gemini' || prepared.kind === 'TEXT') return 0;
  const isResearchOrCompanion = prepared.kind === 'RESEARCH_PLAN'
    || prepared.kind === 'RESEARCH_PLAN_V2'
    || prepared.kind === 'RESEARCH_DECIDE'
    || prepared.kind === 'RESEARCH_ANALYZE_V2'
    || prepared.kind === 'RESEARCH_SYNTH'
    || prepared.kind === 'RESEARCH_SYNTH_V2'
    || prepared.kind === 'COMPANION';
  const isGemini4 = /^gemini-4[-.]/u.test(profile.model ?? '');
  if (!isResearchOrCompanion && !isGemini4) return 0;
  // Google's countTokens API can omit compiled JSON-schema, tool declaration, and thinking tokens
  // billed in generateContent usageMetadata.promptTokenCount (observed +881 tokens on PLAN).
  return Math.max(1_500, Math.min(6_000, Math.ceil(Buffer.byteLength(prepared.generationBody, 'utf8') / 3)));
}
function actualMicros(profile: ProviderProfile, usage: { inputTokens: number; outputTokens: number }): bigint {
  if (profile.pricing.requestMicros > 0n) return profile.pricing.requestMicros;
  return ceilMicros(usage.inputTokens, profile.pricing.inputMicrosPerMillion)
    + ceilMicros(usage.outputTokens, profile.pricing.outputMicrosPerMillion);
}
function completionCost(profile: ProviderProfile, usage: ProviderUsage, reserved: bigint, details: {
  actualUsdMicros?: bigint; reportedCostStatus?: ExtractedProviderResult['reportedCostStatus']; tokenDetails?: ExtractedProviderResult['tokenDetails'];
}): { actual: bigint; anomaly: boolean; overrun: boolean } {
  const cached = profile.pricing.cachedInputMicrosPerMillion === undefined ? 0
    : Math.min(usage.inputTokens, details.tokenDetails?.cachedTokens ?? 0);
  const inputPrice = BigInt(usage.inputTokens - cached) * profile.pricing.inputMicrosPerMillion
    + BigInt(cached) * (profile.pricing.cachedInputMicrosPerMillion ?? 0n);
  const estimated = (inputPrice + 999_999n) / 1_000_000n
    + ceilMicros(usage.outputTokens, profile.pricing.outputMicrosPerMillion);
  const actual = details.actualUsdMicros ?? estimated;
  const overrun = reserved > 0n && actual > reserved;
  return { actual, anomaly: details.reportedCostStatus === 'MALFORMED' || overrun, overrun };
}
function safeReason(reason: unknown): AiRequestReason | undefined {
  const parsed = aiRequestReasonSchema.safeParse(reason);
  return parsed.success ? parsed.data : undefined;
}
function isDefinitiveSentUpstreamFailureOutcome(outcome: string | null | undefined): boolean {
  return typeof outcome === 'string'
    && /\|HTTP=(?:429|5\d\d)\|/u.test(outcome)
    && /\|CERTAINTY=SENT(?:\||$)/u.test(outcome);
}
function isDefinitiveSentHttpFailureOutcome(outcome: string | null | undefined): boolean {
  return typeof outcome === 'string'
    && /\|HTTP=(?:4\d\d|5\d\d)\|/u.test(outcome)
    && /\|CERTAINTY=SENT(?:\||$)/u.test(outcome);
}
function parseQuotaCheckpoint(value: unknown): { version: 1; pools: Record<string, QuotaCheckpointEntry> } {
  if (!isRecord(value) || value.version !== 1 || !isRecord(value.pools)) return { version: 1, pools: {} };
  const pools: Record<string, QuotaCheckpointEntry> = {};
  for (const [key, raw] of Object.entries(value.pools)) {
    if (!/^[a-f0-9]{64}$/u.test(key) || !isRecord(raw) || typeof raw.pacificDay !== 'string' || !/^\d{4}-\d{2}-\d{2}$/u.test(raw.pacificDay)
      || !Number.isSafeInteger(raw.minuteWindow) || (raw.minuteWindow as number) < 0 || !['CUTOVER', 'FRESH_DAY', 'HOLD', 'JOURNAL'].includes(String(raw.source))
      || !Number.isSafeInteger(raw.generation) || typeof raw.capturedAt !== 'string') continue;
    if (raw.source === 'JOURNAL' && raw.exclusiveUseAttestation !== 'PO_EXCLUSIVE_NEXEDU_USAGE') continue;
    const number = (field: unknown) => Number.isSafeInteger(field) && (field as number) >= 0;
    if (!number(raw.dayRequests) || !number(raw.minuteRequests) || !number(raw.minuteTokens)) continue;
    pools[key] = raw as unknown as QuotaCheckpointEntry;
  }
  return { version: 1, pools };
}
function parseStoredResult(value: unknown): SafeStoredResult {
  if (!isRecord(value)) return {};
  const rawUsage = isRecord(value.usage) ? value.usage : undefined;
  const hasUsage = rawUsage && Number.isSafeInteger(rawUsage.inputTokens) && Number.isSafeInteger(rawUsage.outputTokens);
  const cachedTokens = rawUsage && Number.isSafeInteger(rawUsage.cachedTokens) && (rawUsage.cachedTokens as number) >= 0
    ? (rawUsage.cachedTokens as number) : undefined;
  const reasoningTokens = rawUsage && Number.isSafeInteger(rawUsage.reasoningTokens) && (rawUsage.reasoningTokens as number) >= 0
    ? (rawUsage.reasoningTokens as number) : undefined;
  return { ...(isRecord(value.payload) ? { payload: value.payload } : {}),
    ...(safeReason(value.reason) ? { reason: safeReason(value.reason)! } : {}),
    ...(hasUsage
      ? {
          usage: {
            inputTokens: rawUsage.inputTokens as number,
            outputTokens: rawUsage.outputTokens as number,
            ...(cachedTokens !== undefined ? { cachedTokens } : {}),
            ...(reasoningTokens !== undefined ? { reasoningTokens } : {}),
          },
        }
      : {}) };
}
function errorReason(error: unknown): AiRequestReason {
  if (error instanceof AiCapabilityError) {
    if (error.code === 'QUOTA_EXCEEDED') return 'QUOTA_EXCEEDED';
    if (error.code === 'FORBIDDEN') return 'FORBIDDEN';
    if (error.code === 'INVALID_INPUT') return 'INVALID_INPUT';
    if (error.code === 'CONSENT_STALE') return 'CONSENT_STALE';
    return 'UNAVAILABLE';
  }
  if (error instanceof AiProviderInputError && error.code === 'POLICY_DENIED') return 'POLICY_DENIED';
  if (error instanceof GroqProviderError) {
    if (error.category === 'RATE_LIMIT_EXCEEDED') return 'QUOTA_EXCEEDED';
    if (error.category === 'BAD_REQUEST') return 'INVALID_INPUT';
    if (error.category === 'PRECONDITION_FAILED') return 'POLICY_DENIED';
    if (error.category === 'AUTH_FAILED') return 'FORBIDDEN';
    if (error.category === 'TRANSIENT_SERVER_ERROR') return 'UNAVAILABLE';
    if (error.category === 'MALFORMED_RESPONSE' && error.dispatchCertainty === 'SENT') {
      return 'PROVIDER_RESPONSE_INVALID';
    }
    if (error.providerStatus !== undefined && error.providerStatus >= 400 && error.providerStatus < 500
      && ![408, 499].includes(error.providerStatus)) return 'UNAVAILABLE';
    return error.phase === 'GENERATE' && error.dispatchCertainty !== 'NOT_SENT' ? 'UNKNOWN_OUTCOME' : 'UNAVAILABLE';
  }
  if (error instanceof GeminiProviderError) {
    if (error.category === 'QUOTA_EXCEEDED' || error.category === 'RATE_LIMIT_EXCEEDED' || error.category === 'DAILY_QUOTA_EXCEEDED') {
      return 'QUOTA_EXCEEDED';
    }
    if (error.category === 'BAD_REQUEST') return 'INVALID_INPUT';
    if (error.category === 'PRECONDITION_FAILED') return 'POLICY_DENIED';
    if (error.category === 'AUTH_FAILED') return 'FORBIDDEN';
    if (error.category === 'TRANSIENT_SERVER_ERROR') return 'UNAVAILABLE';
    if (error.providerStatus !== undefined && error.providerStatus >= 400 && error.providerStatus < 500
      && ![408, 499].includes(error.providerStatus)) return 'UNAVAILABLE';
    if (error.phase === 'COUNT_TOKENS' && error.providerStatus !== undefined) return 'UNAVAILABLE';
    if (error.phase === 'GENERATE') return 'UNKNOWN_OUTCOME';
  }
  return 'UNKNOWN_OUTCOME';
}

@Injectable()
export class AiCapabilityService implements OnModuleInit, OnModuleDestroy {
  private qualificationOperatorProfile?: string;
  private resultCleanupTimer?: ReturnType<typeof setInterval>;
  private operationalRecoveryTimer?: ReturnType<typeof setTimeout>;
  private shuttingDown = false;
  private readonly backgroundReadinessProbes = new Set<() => boolean>();

  registerBackgroundReadinessProbe(probe: () => boolean): () => void {
    this.backgroundReadinessProbes.add(probe);
    return () => { this.backgroundReadinessProbes.delete(probe); };
  }

  private backgroundWorkerReady(): boolean {
    if (this.backgroundReadinessProbes.size === 0) return false;
    try { return [...this.backgroundReadinessProbes].every(probe => probe()); }
    catch { return false; }
  }

  constructor(
    private readonly prisma: PrismaService,
    private readonly registry: AiProviderRegistry = new AiProviderRegistry(),
    private readonly quota: RedisGeminiQuotaStore = new RedisGeminiQuotaStore(),
    private readonly transport: GeminiProviderTransport = new GeminiProviderTransport(),
    @Optional() @Inject(AI_CLOCK) private readonly now: () => number = Date.now,
    @Optional() @Inject(QUALIFICATION_CALL_BUDGET) readonly qualificationBudget?: QualificationCallBudget,
    @Optional() @Inject(AI_QUALIFICATION_RUNTIME) readonly qualificationRuntime?: AiQualificationRuntimeConfig,
    @Optional() private readonly groqAdapter: GroqProviderAdapter = new GroqProviderAdapter(registry),
    @Optional() private readonly groqTransport: GroqProviderTransport = new GroqProviderTransport(),
    @Optional() private readonly governance?: AiGovernanceService,
    @Optional() private readonly agentAccounts?: AgentAccountClient,
  ) {}

  async onModuleInit(): Promise<void> {
    const routingStatus = this.registry.getAgentRoutingStatus();
    if (geminiRoutingEnabled() && !routingStatus.enabled && !hydrogenRoutingEnabled()) {
      console.warn('[AiCapabilityService] Agent routing uses legacy profiles', { code: routingStatus.reasonCode });
    }
    if (process.env.CACHE_REDIS_URL?.trim()) {
      try { await this.quota.initialize(); } catch { /* Provider admission fails closed; status reads remain available. */ }
    }
    if (process.env.AI_QUALIFICATION_MODE === 'VIBI') return;
    const browser = browserLiveSession();
    if (browser) {
      const cache = getCacheClient();
      if (!cache || this.now() < browser.startsAt || this.now() >= browser.expiresAt) throw new Error('BROWSER_LIVE_SESSION_UNAVAILABLE');
      await browser.bind(async () => {
        if (await cache.set(`nexedu:ai:browser-live:${browser.definition.id}`, 'claimed',
          { NX: true, PXAT: browser.expiresAt }) !== 'OK') return false;
        await recordBrowserLiveBinding(browser);
        return true;
      });
    }
    const devSession = developmentSession();
    if (devSession) {
      if (this.qualificationRuntime || browser) throw new Error('CONFLICTING_DEVELOPMENT_SESSION_MODES');
      const cache = process.env.CACHE_REDIS_URL?.trim() ? getCacheClient() : undefined;
      if (!devSession.definition.operational) {
        await reconcileDevelopmentSession(this.prisma, cache, devSession, this.now());
      } else {
        const recover = async () => {
          if (this.shuttingDown || devSession.isActive() || devSession.isStopped()) return;
          try {
            if (!await this.quota.isAvailable()) await this.quota.initialize();
            const currentCache = getCacheClient();
            if (!currentCache || !await this.quota.isAvailable()) throw new Error('ADMISSION_UNAVAILABLE');
            await reconcileDevelopmentSession(this.prisma, currentCache, devSession, this.now());
          } catch {
            if (!this.shuttingDown && !devSession.isStopped()) {
              this.operationalRecoveryTimer = setTimeout(() => void recover(), 5_000);
              this.operationalRecoveryTimer.unref();
            }
          }
        };
        void recover();
      }
    }
    if (!this.qualificationRuntime && !browser) {
      void this.purgeExpiredResults().catch(() => console.warn('[AiCapabilityService] result cleanup failed', { code: 'RESULT_RETENTION_CLEANUP_FAILED' }));
      this.resultCleanupTimer = setInterval(() => {
        void this.purgeExpiredResults().catch(() => console.warn('[AiCapabilityService] result cleanup failed', { code: 'RESULT_RETENTION_CLEANUP_FAILED' }));
      }, 900_000);
      this.resultCleanupTimer.unref();
    }
  }

  onModuleDestroy(): void {
    this.shuttingDown = true;
    clearTimeout(this.operationalRecoveryTimer);
    clearInterval(this.resultCleanupTimer);
  }

  async purgeExpiredResults(now = new Date()): Promise<number> {
    const expired = await this.prisma.aiProviderRequest.findMany({ where: {
      resultExpiresAt: { lte: now }, result: { not: PrismaRuntime.DbNull },
    }, orderBy: { resultExpiresAt: 'asc' }, take: 100, select: { id: true } });
    if (!expired.length) return 0;
    const updated = await this.prisma.aiProviderRequest.updateMany({ where: {
      id: { in: expired.map((row) => row.id) }, resultExpiresAt: { lte: now }, result: { not: PrismaRuntime.DbNull },
    }, data: { result: PrismaRuntime.DbNull, resultRef: null } });
    return updated.count;
  }

  async initializePoolBaseline(
    projectId: string,
    model: GeminiModel,
    source: 'CUTOVER',
    baseline: { dayRequests: number; minuteRequests: number; minuteTokens: number },
    quotaBucketId?: string,
  ): Promise<{ pool: string; pacificDay: string; source: string; generation: number }> {
    if (source !== 'CUTOVER' || !isRecord(baseline)
      || ![baseline.dayRequests, baseline.minuteRequests, baseline.minuteTokens].every(value => Number.isSafeInteger(value) && Number(value) >= 0)) {
      throw new AiCapabilityError('INVALID_INPUT');
    }
    if (quotaBucketId !== undefined) {
      const configured = this.registry.getAgentRoutingProfiles(true)
        .some(profile => profile.configured && profile.projectId === projectId && profile.model === model
          && profile.quotaBucketId === quotaBucketId && !!profile.qualificationVersion
          && (profile.eligibilityState === 'ENABLED' || profile.eligibilityState === 'QUALIFICATION_ONLY'));
      if (!configured) throw new AiCapabilityError('INVALID_INPUT');
    }
    const pool = geminiQuotaPoolKey(projectId, quotaBucketId ?? model);
    const nowMs = this.now();
    const window = geminiQuotaWindow(nowMs);
    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM ai_runtime_authorities WHERE id = 'ai' FOR UPDATE`;
      const authority = await tx.aiRuntimeAuthority.findUnique({ where: { id: 'ai' }, select: { generation: true, state: true, quotaCheckpoint: true } });
      if (!authority) throw new AiCapabilityError('UNAVAILABLE');
      const checkpoint = parseQuotaCheckpoint(authority.quotaCheckpoint);
      if (authority.state !== 'FROZEN' || !Number.isSafeInteger(authority.generation)) throw new AiCapabilityError('UNAVAILABLE');
      const prior = checkpoint.pools[pool];
      if (prior?.pacificDay === window.pacificDay && prior.source !== 'HOLD') throw new AiCapabilityError('INVALID_INPUT');
      const generation = authority.generation + 1;
      if (!Number.isSafeInteger(generation)) throw new AiCapabilityError('UNAVAILABLE');
      const entry: QuotaCheckpointEntry = {
        pacificDay: window.pacificDay,
        minuteWindow: window.minuteWindow,
        dayRequests: baseline.dayRequests,
        minuteRequests: baseline.minuteRequests,
        minuteTokens: baseline.minuteTokens,
        source,
        generation,
        capturedAt: new Date(nowMs).toISOString(),
      };
      checkpoint.pools[pool] = entry;
      await tx.aiRuntimeAuthority.update({ where: { id: 'ai' }, data: { generation, quotaCheckpoint: checkpoint as Prisma.InputJsonValue } });
      return { pool, pacificDay: window.pacificDay, source, generation };
    });
  }

  async initializePoolBaselineFromJournal(projectId: string, model: GeminiModel,
    attestation: 'PO_EXCLUSIVE_NEXEDU_USAGE'): Promise<{ pool: string; pacificDay: string; source: 'JOURNAL'; generation: number;
      dayRequests: number; minuteRequests: number; minuteTokens: number }> {
    if (attestation !== 'PO_EXCLUSIVE_NEXEDU_USAGE') throw new AiCapabilityError('INVALID_INPUT');
    const pool = geminiQuotaPoolKey(projectId, model);
    const profiles = (['creator-metadata', 'creator-metadata-titles', 'career-intelligence', 'companion-text', 'operator-decision', 'research-text'] as const)
      .flatMap((capability) => this.registry.getCapabilityCandidates(capability, true))
      .filter((profile) => profile.enabled && profile.configured && profile.provider === 'gemini' && profile.model === model
        && profile.projectId && profile.routeVersion && profile.limits);
    const target = profiles.find((profile) => profile.projectId === projectId);
    const equivalentPeer = profiles.find((profile) => profile.projectId !== projectId
      && JSON.stringify(profile.limits) === JSON.stringify(target?.limits));
    if (!target || !equivalentPeer) throw new AiCapabilityError('UNAVAILABLE');

    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM ai_runtime_authorities WHERE id = 'ai' FOR UPDATE`;
      const authority = await tx.aiRuntimeAuthority.findUnique({ where: { id: 'ai' },
        select: { generation: true, state: true, quotaCheckpoint: true } });
      if (!authority || authority.state !== 'ACTIVE' || !Number.isSafeInteger(authority.generation)) {
        throw new AiCapabilityError('UNAVAILABLE');
      }
      const rawCheckpoint = isRecord(authority.quotaCheckpoint) && isRecord(authority.quotaCheckpoint.pools)
        ? authority.quotaCheckpoint.pools : {};
      const checkpoint = parseQuotaCheckpoint(authority.quotaCheckpoint);
      if (Object.hasOwn(rawCheckpoint, pool) || Object.hasOwn(checkpoint.pools, pool)) throw new AiCapabilityError('UNAVAILABLE');

      const freeze = await tx.aiRuntimeAuthority.updateMany({ where: { id: 'ai', generation: authority.generation, state: 'ACTIVE' },
        data: { state: 'FROZEN' } });
      if (freeze.count !== 1) throw new AiCapabilityError('UNAVAILABLE');
      const activeRequest = await tx.aiProviderRequest.findFirst({ where: { status: { in: ['ADMITTED', 'PENDING', 'RUNNING'] } },
        select: { id: true } });
      const activeAttempt = await tx.aiProviderAttempt.findFirst({ where: { dispatchState: 'DISPATCHING' }, select: { id: true } });
      if (activeRequest || activeAttempt) throw new AiCapabilityError('UNAVAILABLE');

      const nowMs = this.now();
      const window = geminiQuotaWindow(nowMs);
      const recovered = await this.quotaRecoveryFromAttempts(tx, pool, window, {
        pacificDay: window.pacificDay, minuteWindow: window.minuteWindow, dayRequests: 0,
        minuteRequests: 0, minuteTokens: 0, source: 'FRESH_DAY', generation: 0, capturedAt: new Date(nowMs).toISOString(),
      });
      const generation = authority.generation + 1;
      if (!Number.isSafeInteger(generation)) throw new AiCapabilityError('UNAVAILABLE');
      checkpoint.pools[pool] = { pacificDay: window.pacificDay, minuteWindow: window.minuteWindow,
        dayRequests: recovered.dayRequests, minuteRequests: recovered.minuteRequests, minuteTokens: recovered.minuteTokens,
        source: 'JOURNAL', generation, capturedAt: new Date(nowMs).toISOString(), exclusiveUseAttestation: attestation };
      const activate = await tx.aiRuntimeAuthority.updateMany({ where: { id: 'ai', generation: authority.generation, state: 'FROZEN' },
        data: { state: 'ACTIVE', generation, quotaCheckpoint: checkpoint as Prisma.InputJsonValue } });
      if (activate.count !== 1) throw new AiCapabilityError('UNAVAILABLE');
      return { pool, pacificDay: window.pacificDay, source: 'JOURNAL' as const, generation,
        dayRequests: recovered.dayRequests, minuteRequests: recovered.minuteRequests, minuteTokens: recovered.minuteTokens };
    });
  }

  async getCapabilityProfile(capabilityValue: string, scopes?: readonly string[], operation?: AiCapabilityRequest['operation']) {
    const parsed = aiCapabilitySchema.safeParse(capabilityValue);
    if (!parsed.success) throw new AiCapabilityError('INVALID_INPUT');
    if (scopes && !scopes.includes(capabilityScope(parsed.data))) throw new AiCapabilityError('FORBIDDEN');
    const featureEnabled = this.governance ? await this.governance.isFeatureEnabled(parsed.data) : true;
    const authority = await this.authority();
    if (parsed.data === 'operator-decision' || parsed.data === 'companion-text') {
      const candidates = this.operationalCandidates(parsed.data, await this.governedCandidates(parsed.data, authority?.state === 'ACTIVE', operation));
      const approved = candidates.find(profile => profile.enabled) ?? candidates[0];
      if (!approved) throw new AiCapabilityError('UNAVAILABLE');
      const backupConsentProfile = scopes ? await this.getBackupConsentProfile(parsed.data, scopes, operation) : undefined;
      return sanitizeCapabilityProfile({ ...approved, featureEnabled, ...(backupConsentProfile ? { backupConsentProfile } : {}) });
    }
    const resolution = await this.resolveCapabilityProfile(parsed.data, authority?.state === 'ACTIVE',
      this.operationalCandidates(parsed.data, await this.governedCandidates(parsed.data, authority?.state === 'ACTIVE', operation)));
    const health: 'HEALTHY' | 'DEGRADED' | 'UNAVAILABLE' = resolution.state === 'AVAILABLE' ? 'HEALTHY'
      : ['PROJECT_QUOTA_EXCEEDED', 'PROJECT_PROVIDER_HOLD'].includes(resolution.state) ? 'DEGRADED' : 'UNAVAILABLE';
    const backupConsentProfile = scopes ? await this.getBackupConsentProfile(parsed.data, scopes, operation) : undefined;
    return sanitizeCapabilityProfile({
      ...resolution.profile,
      featureEnabled,
      enabled: resolution.profile.enabled,
      health,
      availabilityReason: resolution.state,
      ...(backupConsentProfile ? { backupConsentProfile } : {}),
    });
  }

  async getBackupConsentProfile(capabilityValue: string, scopes: readonly string[], operation?: AiCapabilityRequest['operation']): Promise<BackupConsentProfile | undefined> {
    const parsed = aiCapabilitySchema.safeParse(capabilityValue);
    if (!parsed.success) throw new AiCapabilityError('INVALID_INPUT');
    if (!scopes.includes(capabilityScope(parsed.data))) throw new AiCapabilityError('FORBIDDEN');
    if (this.qualificationRuntime?.manifest.qualificationProvider === 'DEEPSEEK') return undefined;
    const profile = await this.currentBackupServingProfile(parsed.data, operation);
    if (!profile?.configured || !profile.model || !profile.routeVersion
      || !profile.termsVersion || !profile.disclosure) return undefined;
    const authority = await this.authority();
    if (authority?.state !== 'ACTIVE') return undefined;
    return backupConsentProfileSchema.parse({ provider: profile.provider, model: profile.model, profileVersion: profile.profileVersion,
      termsVersion: profile.termsVersion, disclosure: profile.disclosure });
  }

  private async currentBackupServingProfile(capability: AiCapability,
    operation?: AiCapabilityRequest['operation'], candidates?: ProviderProfile[]): Promise<ProviderProfile | undefined> {
    const routes = candidates ?? await this.governedCandidates(capability, true, operation);
    const primary = routes.find(candidate => candidate.enabled && candidate.configured);
    const backup = routes.find(candidate => candidate.enabled && candidate.configured && candidate.provider !== primary?.provider)
      ?? (hydrogenRoutingEnabled() && primary?.provider !== 'groq' ? this.groqServingProfile(capability) : undefined);
    return backup && backup.enabled && backup.configured && backup.provider !== primary?.provider ? backup : undefined;
  }

  private groqServingProfile(capability: AiCapability): ProviderProfile | undefined {
    if (!hydrogenRoutingEnabled()) return undefined;
    const base = this.registry.getCapabilityCandidates(capability, true).find(profile => profile.enabled);
    return base && loadGroqProfile(base, GROQ_MODEL, true, 'SERVING');
  }

  async assertCapabilityAvailable(capabilityValue: string, scopes?: readonly string[], backupConsent?: {
    accepted: true; profileVersion: string; termsVersion: string;
  }): Promise<void> {
    if (process.env.NEXEDU_AGENT_OWNER_CREATE_GRANT_JSON !== undefined) throw new AiCapabilityError('UNAVAILABLE');
    const parsed = aiCapabilitySchema.safeParse(capabilityValue);
    if (!parsed.success) throw new AiCapabilityError('INVALID_INPUT');
    if (scopes && !scopes.includes(capabilityScope(parsed.data))) throw new AiCapabilityError('FORBIDDEN');
    const authority = await this.authority();
    if (!authority || authority.state !== 'ACTIVE') throw new AiCapabilityError('UNAVAILABLE');
    const resolution = await this.resolveCapabilityProfile(parsed.data, true);
    if (resolution.state === 'AVAILABLE') return;
    const backup = this.groqServingProfile(parsed.data);
    if (backup && backupConsent?.accepted === true && backupConsent.profileVersion === backup.profileVersion
      && backupConsent.termsVersion === backup.termsVersion && this.canUseBackupAfterCapacity(resolution.state)
      && await this.quota.isAvailable()) return;
    if (hydrogenRoutingEnabled()) throw new AiCapabilityError('UNAVAILABLE');
    if (resolution.state === 'PROJECT_QUOTA_EXCEEDED' || resolution.state === 'GLOBAL_SPEND_SAFETY') {
      throw new AiCapabilityError('QUOTA_EXCEEDED');
    }
    throw new AiCapabilityError('UNAVAILABLE');
  }

  async getRuntimeCapabilities() {
    const authority = await this.authority();
    const authorityActive = authority?.state === 'ACTIVE';
    const workerRequiredCapabilities = new Set<AiCapability>(['companion-text', 'operator-decision', 'research-text']);
    const workerReady = this.backgroundWorkerReady();
    const profiles = await Promise.all(this.registry.getAllCapabilityProfiles(true).map(async (profile) => {
      try {
        const resolution = await this.resolveCapabilityProfile(profile.capability, authorityActive, undefined, 0, authority);
        const workerUnavailable = workerRequiredCapabilities.has(profile.capability) && !workerReady;
        const health: 'HEALTHY' | 'DEGRADED' | 'UNAVAILABLE' = workerUnavailable ? 'UNAVAILABLE'
          : resolution.state === 'AVAILABLE' ? 'HEALTHY'
          : ['PROJECT_QUOTA_EXCEEDED', 'PROJECT_PROVIDER_HOLD'].includes(resolution.state) ? 'DEGRADED' : 'UNAVAILABLE';
        return {
          ...resolution.profile,
          enabled: profile.enabled,
          health,
          capacity: workerUnavailable ? 'UNAVAILABLE' as const
            : resolution.state === 'AVAILABLE' ? 'AVAILABLE' as const
            : ['PROJECT_QUOTA_EXCEEDED', 'PROJECT_PROVIDER_HOLD'].includes(resolution.state) ? 'DEGRADED' as const
              : 'UNAVAILABLE' as const,
          availabilityReason: workerUnavailable ? 'WORKER_UNAVAILABLE' : resolution.state,
        };
      } catch {
        return {
          ...profile,
          enabled: false,
          health: 'UNAVAILABLE' as const,
          capacity: 'UNAVAILABLE' as const,
          availabilityReason: 'UNAVAILABLE',
        };
      }
    }));
    const backup = hydrogenRoutingEnabled() ? await this.getGroqRuntimeStatus(authorityActive) : undefined;
    return { providerDispatchEnabled: authorityActive && profiles.some((profile) => profile.enabled),
      capabilities: profiles.map(sanitizeCapabilityProfile), ...(backup ? { backup } : {}) };
  }

  private async getGroqRuntimeStatus(authorityActive: boolean) {
    const profile = this.groqServingProfile('operator-decision') ?? this.groqServingProfile('career-intelligence')
      ?? this.groqServingProfile('creator-metadata') ?? this.groqServingProfile('research-text');
    let capacity: 'AVAILABLE' | 'UNAVAILABLE' | 'DEGRADED' = 'UNAVAILABLE';
    if (profile && authorityActive) {
      try {
        if (await this.quota.isAvailable()) {
          const groqStatus = await this.inspectGroqCapacity(this.prisma, profile, this.groqAccountPool(profile), 1);
          capacity = groqStatus.ok ? 'AVAILABLE' : groqStatus.kind === 'WAIT_CAPACITY' ? 'DEGRADED' : 'UNAVAILABLE';
        }
      } catch {
        capacity = 'UNAVAILABLE';
      }
    }
    return { provider: 'groq' as const, model: GROQ_MODEL, configured: Boolean(profile), enabled: true, capacity,
      health: capacity === 'AVAILABLE' ? 'HEALTHY' as const : capacity };
  }

  private groqAccountPool(profile: ProviderProfile): string {
    const pool = profile.provider === 'deepseek' || profile.provider === 'vibi'
      ? `${profile.eligibilityState === 'QUALIFICATION_ONLY' ? 'vibi' : 'deepseek'}:${profile.accountAlias}`
      : `groq:${profile.accountAlias}:${profile.model}`;
    return createHash('sha256').update(pool).digest('hex');
  }

  async evaluateCapabilityRoutes(
    capability: AiCapability,
    options?: { groqReservedTokens?: number; authoritySnapshot?: Authority | null },
  ): Promise<CapabilityRouteEvaluation> {
    const authority = options?.authoritySnapshot === undefined ? await this.authority() : options.authoritySnapshot;
    const authorityActive = authority?.state === 'ACTIVE';
    const rawCandidates = await this.governedCandidates(capability, authorityActive);
    const geminiCandidates = this.operationalCandidates(capability, rawCandidates).filter(
      (profile) => profile.provider === 'gemini' && profile.enabled,
    );
    const routes: EvaluatedCapabilityRoute[] = [];
    const nowMs = this.now();

    for (const profile of geminiCandidates) {
      const detailed = await this.capacityAvailabilityDetailed(profile, authority);
      if (detailed.state === 'AVAILABLE') {
        const modelDegradedUntil = profile.model
          ? await this.quota.getModelDegradedUntil?.(profile.model as GeminiModel, nowMs).catch(() => 0) ?? 0
          : 0;
        if (modelDegradedUntil > nowMs) {
          routes.push({
            provider: 'gemini',
            profile,
            capacityState: 'WAIT_CAPACITY',
            reason: 'MODEL_OVERLOADED',
            retryAtMs: modelDegradedUntil,
            waitDimension: 'MODEL_DEGRADED',
          });
          continue;
        }
        routes.push({ provider: 'gemini', profile, capacityState: 'AVAILABLE', reason: 'READY' });
      } else if (detailed.state === 'PROJECT_QUOTA_EXCEEDED' || detailed.state === 'PROJECT_PROVIDER_HOLD') {
        routes.push({
          provider: 'gemini',
          profile,
          capacityState: 'WAIT_CAPACITY',
          reason: detailed.state,
          ...(detailed.retryAtMs !== undefined ? { retryAtMs: detailed.retryAtMs } : {}),
          ...(detailed.waitDimension ? { waitDimension: detailed.waitDimension } : {}),
        });
      } else {
        routes.push({ provider: 'gemini', profile, capacityState: 'UNAVAILABLE', reason: detailed.state });
      }
    }

    const completionProfiles = geminiRoutingEnabled() ? [this.groqServingProfile(capability)]
      : rawCandidates.filter(profile => profile.provider === 'groq' || profile.provider === 'deepseek' || profile.provider === 'vibi');
    for (const groqProfile of completionProfiles) {
      if (!groqProfile?.configured || !groqProfile.enabled || !authorityActive
        || groqProfile.provider !== 'groq' && groqProfile.provider !== 'deepseek' && groqProfile.provider !== 'vibi') continue;
      const provider = groqProfile.provider;
      if (await this.quota.isAvailable().catch(() => false)) {
        const groqCap = await this.inspectGroqCapacity(
          this.prisma,
          groqProfile,
          this.groqAccountPool(groqProfile),
          provider === 'groq' ? options?.groqReservedTokens ?? 1 : 1,
        ).catch(() => ({ ok: false as const, kind: 'UNAVAILABLE' as const, reason: 'REDIS_UNAVAILABLE' as const }));
        if (groqCap.ok) {
          routes.push({ provider, profile: groqProfile, capacityState: 'AVAILABLE', reason: 'READY' });
        } else if (groqCap.kind === 'WAIT_CAPACITY') {
          routes.push({
            provider,
            profile: groqProfile,
            capacityState: 'WAIT_CAPACITY',
            reason: `${provider.toUpperCase()}_${groqCap.dimension}`,
            retryAtMs: groqCap.retryAtMs,
            waitDimension: groqCap.dimension,
          });
        } else {
          routes.push({
            provider,
            profile: groqProfile,
            capacityState: 'UNAVAILABLE',
            reason: groqCap.kind === 'REQUEST_TOO_LARGE' ? 'REQUEST_TOO_LARGE' : groqCap.reason,
          });
        }
      } else {
        routes.push({ provider, profile: groqProfile, capacityState: 'UNAVAILABLE', reason: 'REDIS_UNAVAILABLE' });
      }
    }

    const anyAvailable = routes.some((r) => r.capacityState === 'AVAILABLE');
    const waitRoutes = routes
      .filter((r) => r.capacityState === 'WAIT_CAPACITY' && typeof r.retryAtMs === 'number')
      .sort((a, b) => a.retryAtMs! - b.retryAtMs!);
    return {
      authorityActive,
      routes,
      anyAvailable,
      ...(waitRoutes[0]?.retryAtMs !== undefined ? { earliestWaitRetryAtMs: waitRoutes[0].retryAtMs } : {}),
      ...(waitRoutes[0]?.waitDimension ? { earliestWaitDimension: waitRoutes[0].waitDimension } : {}),
    };
  }

  async getAgentReadinessStatus(
    capability: 'companion-text' | 'operator-decision',
    scopes: readonly string[],
  ): Promise<{
    availabilityState: 'SAFE_OFF' | 'INFERENCE_READY' | 'CREATE_READY' | 'DEGRADED_CAPACITY' | 'SESSION_EXPIRED';
    availabilityReason: string;
  }> {
    if (!scopes.includes(capabilityScope(capability))) {
      return { availabilityState: 'SAFE_OFF', availabilityReason: 'FORBIDDEN_SCOPE' };
    }
    try {
      const devSession = developmentSession();
      if (devSession) {
        if (devSession.isStopped() || !devSession.withinWindow(this.now())) {
          return { availabilityState: 'SESSION_EXPIRED', availabilityReason: 'DEV_SESSION_EXPIRED' };
        }
        if (devSession.definition.operational && !devSession.isActive()) {
          return { availabilityState: 'DEGRADED_CAPACITY', availabilityReason: 'ADMISSION_UNAVAILABLE' };
        }
        if (!devSession.hasRemainingBudget()) {
          return { availabilityState: 'DEGRADED_CAPACITY', availabilityReason: 'DEV_SESSION_CAP_REACHED' };
        }
      }
      const authority = await this.prisma.aiRuntimeAuthority.findUnique({ where: { id: 'ai' },
        select: { generation: true, state: true, backgroundTransportLane: true, quotaCheckpoint: true } }) as Authority | null;
      if (!authority || authority.state !== 'ACTIVE') {
        return { availabilityState: 'SAFE_OFF', availabilityReason: 'RUNTIME_AUTHORITY_INACTIVE' };
      }
      if (authority.backgroundTransportLane !== undefined && authority.backgroundTransportLane !== 'KAFKA') {
        return { availabilityState: 'DEGRADED_CAPACITY', availabilityReason: 'TRANSPORT_LANE_INACTIVE' };
      }
      if (!this.backgroundWorkerReady()) {
        return { availabilityState: 'DEGRADED_CAPACITY', availabilityReason: 'WORKER_UNAVAILABLE' };
      }
      if (hydrogenRoutingEnabled()) {
        const evalResult = await this.evaluateCapabilityRoutes(capability, { authoritySnapshot: authority });
        if (evalResult.anyAvailable) {
          return { availabilityState: 'INFERENCE_READY', availabilityReason: 'READY' };
        }
        if (evalResult.routes.some((r) => r.capacityState === 'WAIT_CAPACITY')) {
          return { availabilityState: 'DEGRADED_CAPACITY', availabilityReason: 'POOL_CAPACITY_UNAVAILABLE' };
        }
        return { availabilityState: 'SAFE_OFF', availabilityReason: 'DEPENDENCY_UNAVAILABLE' };
      }
      const resolution = await this.resolveCapabilityProfile(capability, true, undefined, 0, authority);
      if (resolution.state === 'AVAILABLE') {
        return { availabilityState: 'INFERENCE_READY', availabilityReason: 'READY' };
      }
      if (
        resolution.state === 'PROJECT_QUOTA_EXCEEDED'
        || resolution.state === 'PROJECT_PROVIDER_HOLD'
        || resolution.state === 'GLOBAL_SPEND_SAFETY'
      ) {
        return { availabilityState: 'DEGRADED_CAPACITY', availabilityReason: 'POOL_CAPACITY_UNAVAILABLE' };
      }
      return { availabilityState: 'SAFE_OFF', availabilityReason: 'DEPENDENCY_UNAVAILABLE' };
    } catch {
      return { availabilityState: 'SAFE_OFF', availabilityReason: 'DEPENDENCY_UNAVAILABLE' };
    }
  }

  async prepareCapability(callerService: string, rawRequest: unknown, scopes: readonly string[], scope?: {
    runId: string; actorId: string; resource: { kind: string; id: string; revision?: number }; requestId: string; mode: 'CHECK' | 'LIVE';
  }): Promise<AiCapabilityPreparation> {
    try {
      const prepared = await this.prepareCapabilityPipeline(callerService, rawRequest, scopes, false, scope);
      if (prepared.prior) return { status: 'REJECTED', code: 'REQUEST_EXISTS' };
      if (!prepared.providerRequest || !prepared.profile?.model) return { status: 'NOT_SENT', dispatchCertainty: 'NOT_SENT', code: 'UNAVAILABLE' };
      const arm = this.qualificationRuntime?.manifest.qualificationArm;
      return { status: 'PREPARED', dispatchCertainty: 'NOT_SENT', requestId: prepared.request.requestId, purpose: prepared.request.purpose,
        resource: prepared.request.resource, profileVersion: prepared.profile.profileVersion, model: prepared.profile.model,
        requestBytes: { countTokens: Buffer.byteLength(prepared.providerRequest.countTokensBody, 'utf8'),
          generation: Buffer.byteLength(prepared.providerRequest.generationBody, 'utf8') },
        requestHashes: {
          countTokens: createHash('sha256').update(prepared.providerRequest.countTokensBody, 'utf8').digest('hex'),
          generation: createHash('sha256').update(prepared.providerRequest.generationBody, 'utf8').digest('hex'),
        },
        ...(arm !== undefined ? { qualificationArm: arm,
          systemPromptHash: createHash('sha256').update(operatorSystemPromptForArm(arm), 'utf8').digest('hex') } : {}) };
    } catch (error) {
      return { status: 'NOT_SENT', dispatchCertainty: 'NOT_SENT', code: error instanceof AiCapabilityError ? error.code : 'UNAVAILABLE' };
    }
  }

  async submitCapability(
    callerService: string,
    rawRequest: unknown,
    scopes: readonly string[],
    signal?: AbortSignal,
    researchFence?: { taskId: string; workflowEpoch: number; leaseToken: number; inferenceWorkflowEpoch?: number },
  ): Promise<AiRequestView> {
    return this.submitWithProvider(callerService, rawRequest, scopes, signal, 'default', researchFence);
  }

  async submitQualificationBenchmarkCase(rawRequest: AiCapabilityRequest, model: GroqModel, signal?: AbortSignal): Promise<AiRequestView> {
    const grant = this.qualificationRuntime?.manifest.groqBenchmark;
    const budget = this.qualificationBudget;
    const parsed = aiCapabilityRequestSchema.safeParse(rawRequest);
    if (this.qualificationRuntime?.mode !== 'LIVE' || !grant || !budget || !parsed.success
      || process.env.NEXEDU_AGENT_OWNER_CREATE_GRANT_JSON !== undefined) throw new AiCapabilityError('FORBIDDEN');
    const request = parsed.data;
    const input = groqQualificationInput.safeParse(request.input);
    const now = this.now();
    const deadlineAt = Math.min(Date.parse(request.deadlineAt), Date.parse(grant.expiresAt));
    const binding = grant.cases.find(entry => entry.requestId === request.requestId);
    const researchPriceCheck = grant.maxPhysicalCalls === 2 && binding?.caseId === 'AGENT2'
      && request.purpose === 'research-text' && request.inputSchema === 'research.synthesize.v1';
    const syntheticBenchmark = grant.maxPhysicalCalls !== 2 && input.success && binding?.caseId === input.data.workload
      && request.inputSchema === 'qualification.groq-benchmark.v1';
    if ((!researchPriceCheck && !syntheticBenchmark) || !binding
      || binding.model !== model || binding.requestHash !== serviceBodyHash(request)
      || request.provenance.actorId !== grant.actorId || request.provenance.source !== 'SYSTEM'
      || request.dataPolicy !== 'GENERAL' || !inputHashMatches(request.input, request.inputHash)
      || request.resource || request.backupConsent || request.routingRequirements || request.routingQualificationV1
      || request.options.preferredModel || request.options.maxOutputTokens > grant.maxOutputTokensPerCall
      || !(deadlineAt > now) || signal?.aborted) throw new AiCapabilityError('FORBIDDEN');
    const payloadHash = requestPayloadHash(request);
    const prior = await this.findRequest(GROQ_QUALIFICATION_CALLER, request.requestId);
    if (prior) throw new AiCapabilityError('REQUEST_MISMATCH');
    const authority = await this.authority();
    if (!authority || authority.state !== 'ACTIVE' || !await this.quota.isAvailable()) throw new AiCapabilityError('UNAVAILABLE');
    const base = this.registry.getCapabilityProfile(request.purpose, true);
    const qualificationProfile = loadGroqProfile(base, model, true, 'QUALIFICATION_ONLY');
    if (!qualificationProfile) throw new AiCapabilityError('UNAVAILABLE');
    const profile = researchPriceCheck ? { ...qualificationProfile, maxInputTokens: grant.maxInputTokensPerCall,
      maxOutputTokens: grant.maxOutputTokensPerCall } : qualificationProfile;
    const prepared = researchPriceCheck ? this.groqAdapter.prepare(request, profile)
      : this.groqAdapter.prepareGroqQualification(profile, groqQualificationInput.parse(request.input), request.options.maxOutputTokens);
    const actorHash = createHash('sha256').update(grant.actorId).digest('hex');
    const created = await this.createRequest(GROQ_QUALIFICATION_CALLER, request, payloadHash, profile, authority, new Date(now), actorHash);
    if (!created.created) throw new AiCapabilityError('REQUEST_MISMATCH');
    return this.dispatch(created.request, request, profile, prepared, authority, Math.min(deadlineAt, now + profile.timeoutMs), signal);
  }

  async submitVibiQualificationCase(rawRequest: AiCapabilityRequest, model: VibiModel, signal?: AbortSignal): Promise<AiRequestView> {
    const now = this.now();
    if (process.env.AI_QUALIFICATION_MODE !== 'VIBI' || resolveAiProcessRole() !== 'api' || this.qualificationRuntime || this.qualificationBudget
      || process.env.NEXEDU_AGENT_OWNER_CREATE_GRANT_JSON !== undefined) throw new AiCapabilityError('FORBIDDEN');
    let grant: VibiQualificationGrant;
    let request: AiCapabilityRequest;
    try {
      grant = loadVibiQualificationGrant(process.env, now);
      request = authorizeVibiQualificationCase(grant, rawRequest, model, now);
    } catch { throw new AiCapabilityError('FORBIDDEN'); }
    if (!inputHashMatches(request.input, request.inputHash)
      || signal?.aborted) throw new AiCapabilityError('FORBIDDEN');
    const authority = await this.authority();
    if (!authority || authority.state !== 'ACTIVE' || !await this.quota.isAvailable()) throw new AiCapabilityError('UNAVAILABLE');
    const profile = loadVibiQualificationProfile(this.registry.getCapabilityProfile(request.purpose, true), model, grant.definition);
    if (!profile || request.options.maxOutputTokens > profile.maxOutputTokens) throw new AiCapabilityError('UNAVAILABLE');
    const prepared = this.groqAdapter.prepare(request, profile);
    const deadlineAt = Math.min(Date.parse(request.deadlineAt), grant.expiresAt, now + profile.timeoutMs);
    if (deadlineAt - PROVIDER_SETTLEMENT_RESERVE_MS <= now || !prepared.inputEstimateTokens) throw new AiCapabilityError('FORBIDDEN');
    // A gateway token counter is unqualified. Reserve the entire approved input cap instead of the local estimate.
    const maxCost = reserveMicros(profile, profile.maxInputTokens, prepared.maxOutputTokens);
    if (maxCost * BigInt(grant.definition.cases.length) > BigInt(grant.definition.maxUsdMicros)) throw new AiCapabilityError('QUOTA_EXCEEDED');
    const created = await this.createRequest(VIBI_QUALIFICATION_CALLER, request, requestPayloadHash(request), profile,
      authority, new Date(now), undefined, [], undefined, undefined, undefined, undefined, grant);
    if (!created.created) throw new AiCapabilityError('REQUEST_MISMATCH');
    return this.dispatch(created.request, request, profile, prepared, authority, deadlineAt, signal);
  }

  async submitBackupCapability(
    callerService: string,
    rawRequest: unknown,
    scopes: readonly string[],
    signal?: AbortSignal,
    researchFence?: { taskId: string; workflowEpoch: number; leaseToken: number; inferenceWorkflowEpoch?: number },
  ): Promise<AiRequestView> {
    return this.submitWithProvider(callerService, rawRequest, scopes, signal, 'backup', researchFence);
  }

  private canUseBackupAfterCapacity(state: CapacityState): boolean {
    return state === 'PROJECT_QUOTA_EXCEEDED' || state === 'PROJECT_PROVIDER_HOLD' || state === 'PROJECT_UNAVAILABLE';
  }

  private async submitWithProvider(callerService: string, rawRequest: unknown, scopes: readonly string[], signal: AbortSignal | undefined,
    provider: 'default' | 'backup',
    researchFence?: { taskId: string; workflowEpoch: number; leaseToken: number; inferenceWorkflowEpoch?: number }): Promise<AiRequestView> {
    if (this.qualificationRuntime?.mode === 'CHECK' || process.env.NEXEDU_AGENT_OWNER_CREATE_GRANT_JSON !== undefined) {
      throw new AiCapabilityError('FORBIDDEN');
    }
    const browser = browserLiveSession();
    const capability = await this.prepareCapabilityPipeline(callerService, rawRequest, scopes, true, undefined, provider).catch(error => {
      if (error instanceof AiCapabilityError && [429, 503].includes(error.statusCode)) browser?.stop();
      throw error;
    });
    const { request, payloadHash, authority, profile, providerRequest, actorHash, qualificationExpiresAt, skippedCandidates, prior, capacityFailure, demo, study } = capability;
    if (prior) return this.replay(prior, payloadHash);
    if (!authority || !profile) throw new AiCapabilityError('UNAVAILABLE');
    const now = new Date(this.now());
    const row = await this.createRequest(callerService, request, payloadHash, profile, authority, now, actorHash, skippedCandidates, capacityFailure, demo, study);
    if (!row.created) return this.replay(row.request, payloadHash);
    if (capacityFailure) {
      return this.finishGeminiPreDispatchFailure(row.request, profile, authority, request, capacityFailure);
    }
    if (Date.parse(request.deadlineAt) <= now.getTime()) return this.finishWithoutDispatch(row.request, 'FAILED', 'EXPIRED');
    if (!profile.enabled || !providerRequest) {
      const reason: AiRequestReason = request.purpose === 'draft-assistance' || request.dataPolicy !== 'GENERAL' ? 'POLICY_DENIED'
        : profile.configured ? 'POLICY_DENIED' : 'UNAVAILABLE';
      return this.finishWithoutDispatch(row.request, 'FAILED', reason);
    }
    const deadlineAt = Math.min(Date.parse(request.deadlineAt), now.getTime() + profile.timeoutMs,
      qualificationExpiresAt ?? Number.MAX_SAFE_INTEGER);
    if (deadlineAt <= this.now()) return this.finishWithoutDispatch(row.request, 'FAILED', 'EXPIRED');
    const probePool = profile.provider === 'gemini' && developmentSession()?.definition.operational && profile.projectId && profile.model
      ? geminiQuotaPoolKey(profile.projectId, profile.quotaBucketId ?? profile.model) : undefined;
    let probing = false;
    let recovered = false;
    try {
      if (probePool && typeof this.quota.claimRecoveryProbe === 'function') {
        const admission = await this.quota.claimRecoveryProbe(probePool, request.requestId, this.now(), deadlineAt).catch(() => undefined);
        if (!admission) return this.finishWithoutDispatch(row.request, 'FAILED', 'UNAVAILABLE');
        if (admission === 'HOLD') return this.finishGeminiPreDispatchFailure(row.request, profile, authority, request, 'PROVIDER_HOLD');
        probing = admission === 'PROBE';
      }
      const firstDeadlineAt = profile.provider === 'gemini' && hydrogenRoutingEnabled()
        ? Math.min(deadlineAt, this.now() + (request.purpose === 'research-text' ? 32_000 : 22_000)) : deadlineAt;
      let result = await this.dispatch(row.request, request, profile, providerRequest, authority, firstDeadlineAt, signal, researchFence);
      recovered = result.status === 'SETTLED';
      if (result.status !== 'SETTLED' && capability.failoverCandidates?.length) {
        result = await this.tryLinkedFailover(
          row.request,
          request,
          result,
          capability.failoverCandidates,
          authority,
          Math.min(Date.parse(request.deadlineAt), qualificationExpiresAt ?? Number.MAX_SAFE_INTEGER),
          signal,
          researchFence,
        );
      }
      if (result.status !== 'SETTLED') browser?.stop();
      return result;
    } catch (error) { browser?.stop(); throw error; }
    finally {
      if (probePool && probing) await this.quota.finishRecoveryProbe(probePool, request.requestId, recovered)
        .catch(() => { /* The shared lease expires at the existing request deadline. */ });
    }
  }

  private async finishGeminiPreDispatchFailure(row: any, profile: ProviderProfile, authority: Authority, request: AiCapabilityRequest,
    reason: 'PROVIDER_HOLD' | 'DAILY_QUOTA_EXCEEDED'): Promise<AiRequestView> {
    await this.createAttempt(row, profile, authority, 'GENERATE', new Date(request.deadlineAt), {
      outcome: `GEMINI_PRE_DISPATCH_${reason}`, settledAt: new Date(this.now()),
    });
    return this.finishWithoutDispatch(row, 'FAILED', reason === 'DAILY_QUOTA_EXCEEDED' ? 'QUOTA_EXCEEDED' : 'UNAVAILABLE');
  }

  private async prepareCapabilityPipeline(callerService: string, rawRequest: unknown, scopes: readonly string[], forDispatch: boolean,
    scope?: { runId: string; actorId: string; resource: { kind: string; id: string; revision?: number }; requestId: string; mode: 'CHECK' | 'LIVE' },
    provider: 'default' | 'backup' = 'default'): Promise<{
      request: AiCapabilityRequest; payloadHash: string; authority?: Authority; profile?: ProviderProfile; providerRequest?: PreparedProviderRequest;
      actorHash?: string; qualificationExpiresAt?: number; skippedCandidates: Array<{ alias: string; state: CapacityState }>;
      prior?: any; capacityFailure?: 'PROVIDER_HOLD' | 'DAILY_QUOTA_EXCEEDED'; demo?: ResearchDemoGrant;
      study?: { grant: ResearchStudyGrant; grantHash: string; studyCase: ResearchStudyCase };
      failoverCandidates?: ProviderProfile[];
    }> {
    const parsed = aiCapabilityRequestSchema.safeParse(rawRequest);
    if (!parsed.success) throw new AiCapabilityError('INVALID_INPUT');
    const request = parsed.data;
    const browser = browserLiveSession();
    if (browser && (provider !== 'default' || callerService !== 'ai-service' || request.dataPolicy !== 'GENERAL'
      || request.backupConsent || !['companion-text', 'operator-decision'].includes(request.purpose)
      || (browser.definition.scope === 'OPERATOR_ONLY' && request.purpose === 'companion-text')
      || (browser.definition.scope === 'COMPANION_ONLY' && request.purpose === 'operator-decision'))) {
      throw new AiCapabilityError('FORBIDDEN');
    }
    this.assertCaller(callerService, request, scopes);
    if (!inputHashMatches(request.input, request.inputHash)) throw new AiCapabilityError('INVALID_INPUT');
    const prior = await this.findRequest(callerService, request.requestId);
    const priorPolicyVersion = isRecord(prior?.routingSnapshot) && typeof prior.routingSnapshot.policyVersion === 'string'
      ? prior.routingSnapshot.policyVersion : undefined;
    const payloadHash = requestPayloadHash(request, priorPolicyVersion);
    if (prior) {
      if (!forDispatch) return { request, payloadHash, prior, skippedCandidates: [] };
      if (prior.inputHash !== payloadHash) throw new AiCapabilityError('REQUEST_MISMATCH');
      await this.assertActorAccess(request, undefined as unknown as ProviderProfile);
      if (this.qualificationRuntime || scope || browser) {
        const owner = await this.persistedCapabilityOwner(request);
        if (browser && owner?.ownerId !== browser.definition.actorId) throw new AiCapabilityError('FORBIDDEN');
        await this.assertQualificationManifest(request, scope, forDispatch, owner, owner?.ownerId);
      }
      return { request, payloadHash, prior, skippedCandidates: [] };
    }

    await this.assertGovernanceEnabled(request.purpose, request.operation);

    const authority = await this.authority();
    if (!authority) throw new AiCapabilityError('UNAVAILABLE');
    if (authority.state !== 'ACTIVE') throw new AiCapabilityError('UNAVAILABLE');
    if (scope && (scope.requestId !== request.requestId || scope.resource.kind !== request.resource?.kind
      || scope.resource.id !== request.resource?.id || scope.resource.revision !== request.resource?.revision)) throw new AiCapabilityError('FORBIDDEN');
    if (scope?.mode === 'CHECK' && forDispatch) throw new AiCapabilityError('FORBIDDEN');
    let persistedOwner: PersistedCapabilityOwner | undefined;
    let qualificationActorId: string | undefined;
    const qualification = request.routingQualificationV1 ? loadAgentRoutingQualification(process.env, this.now()) : undefined;
    if (request.routingQualificationV1) {
      if (!qualification || qualification.runId !== request.routingQualificationV1.runId || callerService !== 'ai-service') {
        throw new AiCapabilityError('FORBIDDEN');
      }
      if (request.purpose === 'operator-decision' && request.resource?.kind === 'OPERATOR_TASK'
        && request.provenance.taskId === request.resource.id) {
        persistedOwner = await this.persistedCapabilityOwner(request);
        qualificationActorId = persistedOwner?.ownerId;
      } else if (request.purpose === 'companion-text' && request.resource?.kind === 'COMPANION_TURN'
        && request.provenance.turnId === request.resource.id) {
        persistedOwner = await this.persistedCapabilityOwner(request);
        qualificationActorId = persistedOwner?.ownerId;
      }
      if (!qualificationActorId || !qualification.allowedActors.includes(qualificationActorId)) throw new AiCapabilityError('FORBIDDEN');
    }
    if (request.purpose === 'companion-text' && request.resource?.kind === 'COMPANION_TURN' && !request.routingQualificationV1) {
      persistedOwner = await this.persistedCapabilityOwner(request);
      qualificationActorId = persistedOwner?.ownerId;
      if (!qualificationActorId) throw new AiCapabilityError('FORBIDDEN');
    }
    if (request.purpose === 'operator-decision' && request.resource?.kind === 'OPERATOR_TASK' && !request.routingQualificationV1) {
      persistedOwner = await this.persistedCapabilityOwner(request);
      qualificationActorId = persistedOwner?.ownerId;
      if (!qualificationActorId) throw new AiCapabilityError('FORBIDDEN');
    }
    if (request.purpose === 'research-text' && request.resource?.kind === 'RESEARCH_TASK') {
      persistedOwner = await this.persistedCapabilityOwner(request);
      qualificationActorId = persistedOwner?.ownerId;
      if (!qualificationActorId) throw new AiCapabilityError('FORBIDDEN');
    }
    const study = forDispatch ? await this.authorizeResearchStudy(request, persistedOwner, callerService, provider, this.prisma) : undefined;
    const demo = forDispatch && !study ? await this.authorizeResearchDemo(request, persistedOwner, callerService, provider, this.prisma) : undefined;
    await this.assertQualificationManifest(request, scope, forDispatch, persistedOwner, qualificationActorId);
    const devSession = developmentSession();
    if (devSession) {
      const courseMetadata = !geminiRoutingEnabled() && callerService === 'course-service'
        && (request.purpose === 'creator-metadata' || request.purpose === 'creator-metadata-titles');
      if (devSession.definition.operational && courseMetadata) {
        if (provider !== 'default' || request.dataPolicy !== 'GENERAL' || request.resource?.kind !== 'COURSE'
          || request.provenance.source !== 'COURSE_FACADE') throw new AiCapabilityError('FORBIDDEN');
      } else if (request.purpose === 'career-intelligence') {
        if (callerService !== 'learning-service' || provider !== 'default' || request.dataPolicy !== 'GENERAL'
          || request.resource?.kind !== 'CAREER_PROFILE' || !request.resource?.id || request.consent.accepted !== true) {
          throw new AiCapabilityError('FORBIDDEN');
        }
        if (!devSession.definition.operational) {
          const careerActorId = request.provenance.actorId ?? request.resource.id;
          if (request.provenance.source !== 'LEARNING_FACADE'
            || (request.provenance.actorId && request.provenance.actorId !== request.resource.id)
            || !devSession.allows(careerActorId, this.now())) {
            throw new AiCapabilityError('FORBIDDEN');
          }
        }
      } else {
        const lane = request.purpose === 'operator-decision' ? 'OPERATOR' as const : 'COMPANION' as const;
        // Operational serving authorization comes from the current persisted owner/grant and
        // the AI actor grant. The development profile's actor allowlist is a stale rollout
        // snapshot and must not shadow a later database grant. Evaluation sessions remain
        // bounded by their explicit actor/time envelope.
        if (!persistedOwner || (!devSession.definition.operational
          && (!devSession.allows(persistedOwner.ownerId, this.now(), lane)
            || (persistedOwner.acceptedAt?.getTime() ?? 0) < devSession.startsAt))) {
          throw new AiCapabilityError('FORBIDDEN');
        }
        if (devSession.definition.operational) {
          if (request.dataPolicy !== 'GENERAL' || !['companion-text', 'operator-decision', 'research-text'].includes(request.purpose)) {
            throw new AiCapabilityError('FORBIDDEN');
          }
          if (provider === 'backup') {
            await this.assertOperationalBackup(callerService, request, persistedOwner, devSession.definition.id);
          }
        }
      }
    }
    if (browser) {
      const lane = request.purpose === 'operator-decision' ? 'OPERATOR' as const : 'COMPANION' as const;
      if (!persistedOwner || !browser.allows(persistedOwner.ownerId, this.now(), lane)
        || (persistedOwner.acceptedAt?.getTime() ?? 0) < browser.startsAt
        || request.purpose === 'companion-text' && (persistedOwner.conversationCreatedAt?.getTime() ?? 0) < browser.startsAt) {
        throw new AiCapabilityError('FORBIDDEN');
      }
      if (request.purpose === 'companion-text') {
        const read = request.inputSchema === 'companion.read.v1' ? companionReadDecisionInputV1Schema.parse(request.input) : undefined;
        const generation = read?.generation ?? companionGenerationInputSchema.parse(request.input);
        const allowed = (ref: { kind: string; id?: string }) => ref.kind === 'SKILL_ROADMAP'
          && ref.id !== undefined && browser.definition.publicRoadmapIds.includes(ref.id);
        if (generation.actionOptions || generation.passages.some(passage => passage.target.kind !== 'CONTEXT' || !allowed(passage.target.ref))
          || generation.readView?.candidates.some(candidate => !browser.definition.publicRoadmapIds.includes(candidate.id))
          || read?.displayedRefs.some(ref => !allowed(ref)) || read?.observations.some(({ page }) =>
            page.status === 'OK' && (page.provenance.exportDisposition !== 'GENERAL'
              || page.provenance.entityRefs.filter(ref => ref.kind !== 'ITEM').some(ref => !allowed(ref))))) {
          throw new AiCapabilityError('FORBIDDEN');
        }
      }
    }
    const routing = request.routingRequirements ? { decision: resolveAgentRouting(request.routingRequirements),
      agentCapability: request.purpose === 'operator-decision' ? 'OPERATOR' as const
        : request.inputSchema === 'companion.read.v1' ? 'COMPANION_READ' as const : 'COMPANION_INITIAL' as const,
      projectStartIndex: 0, ...(qualification ? { qualificationRunId: qualification.runId, qualificationActorId } : {}) } : undefined;
    if (routing) {
      let advanced = false;
      if (routing.agentCapability === 'COMPANION_INITIAL' && request.routingRequirements?.reasoning === 'COMPLEX') {
        const turn = await this.prisma.learningCompanionTurn.findUnique({ where: { id: request.provenance.turnId },
          select: { usageJournal: true } });
        const journal = isRecord(turn?.usageJournal) ? turn.usageJournal : undefined;
        const phases = Array.isArray(journal?.requests) ? journal.requests.flatMap(value => isRecord(value) ? [value] : []) : [];
        const active = phases.find(phase => phase.phase === 'INITIAL_ADVANCED');
        const initial = phases.find(phase => phase.phase === 'DECIDE');
        if (journal?.activePhase !== 'INITIAL_ADVANCED' || active?.requestId !== request.requestId
          || typeof initial?.requestId !== 'string' || initial.inputHash !== request.inputHash
          || active.inputHash !== serviceBodyHash({ input: request.input, initialRequestId: initial.requestId,
            decision: { kind: 'REQUEST_ADVANCED', reason: 'MULTI_CONSTRAINT_REASONING' } })) throw new AiCapabilityError('FORBIDDEN');
        const settled = await this.findRequest(callerService, initial.requestId);
        const result = isRecord(settled?.result) && isRecord(settled.result.payload) ? settled.result.payload : undefined;
        if (settled?.status !== 'SETTLED' || !isRecord(result?.decision)
          || result.decision.kind !== 'REQUEST_ADVANCED' || result.decision.reason !== 'MULTI_CONSTRAINT_REASONING') throw new AiCapabilityError('FORBIDDEN');
        advanced = true;
      }
      let expected;
      try { expected = deriveAgentRoutingRequirements(routing.agentCapability, request.inputSchema, request.input, advanced); }
      catch { throw new AiCapabilityError('INVALID_INPUT'); }
      if (serviceBodyHash(expected) !== serviceBodyHash(request.routingRequirements)) throw new AiCapabilityError('FORBIDDEN');
    }
    const pinDialogue = forDispatch && this.qualificationRuntime?.mode === 'LIVE'
      && this.qualificationRuntime.manifest.scope === 'OPERATOR_ONLY'
      && this.qualificationRuntime.manifest.operatorDialogue && request.purpose === 'operator-decision';
    const profileIdentity = (profile: ProviderProfile) => serviceBodyHash({ projectId: profile.projectId, model: profile.model,
      profileVersion: profile.profileVersion, keyHash: createHash('sha256').update(profile.apiKey ?? '').digest('hex') });
    const inDialogue = (profile: ProviderProfile) => !pinDialogue || !this.qualificationOperatorProfile
      || profileIdentity(profile) === this.qualificationOperatorProfile;
    const runtimeManifest = this.qualificationRuntime?.manifest;
    const hydrogenOnly = hydrogenRoutingEnabled();
    const backupRoute = provider === 'backup';
    const cutoverRoute = !geminiRoutingEnabled() && !study && !demo && !browser && !runtimeManifest
      && !qualification && (!devSession || Boolean(devSession.definition.operational));
    const preferredModel = hydrogenOnly || cutoverRoute ? undefined : request.options.preferredModel;
    if (preferredModel) {
      const allowedModels = AI_POLICY.geminiTaskChains[request.purpose] as readonly string[];
      if (!allowedModels.includes(preferredModel)) throw new AiCapabilityError('FORBIDDEN');
    }
    const filterPinned = (pool: ProviderProfile[]): ProviderProfile[] => {
      const dialoguePool = pool.filter(inDialogue);
      let scopedPool: ProviderProfile[];
      if (study) {
        const pin = study.grant.definition.route;
        scopedPool = dialoguePool.filter(candidate => candidate.provider === 'gemini'
          && candidate.projectId === pin.projectId && candidate.model === pin.model
          && candidate.profileVersion === pin.profileVersion && candidate.termsVersion === pin.termsVersion);
      } else if (demo) {
        const pin = request.purpose === 'research-text' ? demo.definition.research : demo.definition.companion;
        if (preferredModel && (request.purpose === 'research-text' || request.purpose === 'companion-text')) {
          const allowedModels = AI_POLICY.geminiTaskChains[request.purpose] as readonly string[];
          scopedPool = dialoguePool.filter(candidate => candidate.provider === 'gemini'
            && candidate.projectId === pin.projectId && Boolean(candidate.model && allowedModels.includes(candidate.model)));
        } else {
          scopedPool = dialoguePool.filter(candidate => candidate.provider === 'gemini'
            && candidate.projectId === pin.projectId && candidate.model === pin.model
            && candidate.profileVersion === pin.profileVersion && candidate.termsVersion === pin.termsVersion);
        }
      } else {
    const pinnedScope = browser?.definition;
        if (hydrogenOnly && devSession?.definition.operational && !browser && !runtimeManifest?.pinnedRoute) {
          scopedPool = this.operationalCandidates(request.purpose, dialoguePool);
        } else if (pinnedScope && request.purpose === 'research-text') {
          const researchModels = AI_POLICY.geminiTaskChains['research-text'] as readonly string[];
          const matchedResearch = dialoguePool.filter(candidate =>
            candidate.provider === 'gemini'
            && Boolean(candidate.model && researchModels.includes(candidate.model)));
          if (matchedResearch.length === 0) throw new AiCapabilityError('FORBIDDEN');
          scopedPool = matchedResearch;
        } else if (pinnedScope && request.purpose === 'career-intelligence') {
          const careerModels = AI_POLICY.geminiTaskChains['career-intelligence'] as readonly string[];
          const matchedCareer = dialoguePool.filter(candidate =>
            candidate.provider === 'gemini'
            && Boolean(candidate.model && careerModels.includes(candidate.model)));
          if (matchedCareer.length === 0) throw new AiCapabilityError('FORBIDDEN');
          scopedPool = matchedCareer;
        } else if (!runtimeManifest?.pinnedRoute && pinnedScope && request.purpose === 'companion-text' && preferredModel) {
          const matchedCompanion = dialoguePool.filter(candidate =>
            candidate.provider === 'gemini'
            && candidate.projectId === pinnedScope.companion.projectId);
          if (matchedCompanion.length === 0) throw new AiCapabilityError('FORBIDDEN');
          scopedPool = matchedCompanion;
        } else {
          const pinned = runtimeManifest?.pinnedRoute ?? (pinnedScope
            ? request.purpose === 'companion-text' ? pinnedScope.companion : pinnedScope.operator : undefined);
          if (browser && !pinned) throw new AiCapabilityError('FORBIDDEN');
          if (!pinned || dialoguePool.length === 0) {
            scopedPool = dialoguePool;
          } else {
            const matched = dialoguePool.filter(candidate =>
              candidate.model === pinned.model
              && candidate.projectId === pinned.projectId
              && candidate.profileVersion === pinned.profileVersion
              && (!pinnedScope || 'termsVersion' in pinned && candidate.termsVersion === pinned.termsVersion));
            if (matched.length === 0) throw new AiCapabilityError('FORBIDDEN');
            scopedPool = matched;
          }
        }
      }
      if (preferredModel && !study) {
        const preferredPool = scopedPool.filter(candidate =>
          candidate.provider === 'gemini' && candidate.model === preferredModel);
        if (preferredPool.length === 0) throw new AiCapabilityError('FORBIDDEN');
        return preferredPool;
      }
      return scopedPool;
    };
    let candidates = backupRoute
      ? [await this.currentBackupServingProfile(request.purpose, request.operation)].filter((profile): profile is ProviderProfile => profile !== undefined)
      : filterPinned(await this.governedCandidates(request.purpose, true, request.operation, routing));
    if (backupRoute) {
      const profile = candidates[0];
      if (!profile || !devSession?.definition.operational || !persistedOwner || callerService !== 'ai-service'
        || browser || demo || study || runtimeManifest || !await this.quota.isAvailable()) throw new AiCapabilityError('UNAVAILABLE');
      if (request.dataPolicy !== 'GENERAL' || !request.backupConsent
        || request.backupConsent.profileVersion !== profile.profileVersion || request.backupConsent.termsVersion !== profile.termsVersion) {
        throw new AiCapabilityError('CONSENT_STALE');
      }
    }
    if (!routing && (request.purpose === 'companion-text' || request.purpose === 'operator-decision')
      && candidates.some(candidate => candidate.agentRoutingEnabled)) throw new AiCapabilityError('INVALID_INPUT');
    const initialProfile = candidates[0];
    if (!initialProfile) throw new AiCapabilityError('UNAVAILABLE');
    this.assertProvenance(callerService, request);
    if (request.consent.profileVersion !== initialProfile.profileVersion || request.consent.termsVersion !== initialProfile.termsVersion) {
      throw new AiCapabilityError('CONSENT_STALE');
    }
    this.assertDataPolicy(callerService, request);
    const actorHash = qualificationActorId
      ? createHash('sha256').update(qualificationActorId).digest('hex') : await this.budgetActorHash(request);
    let prepared: PreparedProviderRequest | undefined;
    let startIndex = 0;
    const routeProfile = candidates.find((candidate) => candidate.enabled && candidate.routeVersion);
    const distinctProjects = new Set(candidates.filter(candidate => candidate.enabled && candidate.projectId).map(candidate => candidate.projectId)).size;
    const projectCount = routing ? distinctProjects : (distinctProjects || candidates.length);
    if (!hydrogenOnly && provider === 'default' && forDispatch && routeProfile && projectCount > 1) {
      try { startIndex = await this.quota.selectProjectIndex(routeProfile.routeVersion!, callerService, request.requestId, projectCount); }
      catch { throw new AiCapabilityError('UNAVAILABLE'); }
    }
    if (routing && provider === 'default' && !hydrogenOnly && !cutoverRoute) {
      candidates = filterPinned(this.registry.getCapabilityCandidates(request.purpose, true, { ...routing, projectStartIndex: startIndex }));
      startIndex = 0;
    }
    const resolution = backupRoute
      ? { profile: candidates[0]!, state: candidates[0]!.enabled ? 'AVAILABLE' as const : 'COMMON_UNAVAILABLE' as const, candidates: [] }
      : await this.resolveCapabilityProfile(request.purpose, true, candidates, startIndex, authority);
    let capacityFailure: 'PROVIDER_HOLD' | 'DAILY_QUOTA_EXCEEDED' | undefined;
    const linkedFailoverAllowed = provider === 'default' && forDispatch && !this.qualificationRuntime && !study && !demo && !browser
      && request.purpose !== 'draft-assistance';
    const statelessBackup = linkedFailoverAllowed && request.dataPolicy === 'GENERAL'
      ? candidates.find(candidate => candidate.enabled && candidate.provider !== initialProfile.provider
        && ((request.consent.profileVersion === candidate.profileVersion && request.consent.termsVersion === candidate.termsVersion)
          || (request.backupConsent?.accepted === true && request.backupConsent.profileVersion === candidate.profileVersion
            && request.backupConsent.termsVersion === candidate.termsVersion)))
      : undefined;
    let selectedProfile = resolution.profile;
    if (candidates.some((candidate) => candidate.enabled) && resolution.state !== 'AVAILABLE') {
      if (forDispatch) this.recordCapacityFailure(request.purpose, request.requestId, resolution);
      const localProviderFailure = provider === 'default' && forDispatch && callerService === 'ai-service'
        && this.groqServingProfile(request.purpose)
        && ['companion-text', 'operator-decision', 'research-text'].includes(request.purpose)
        && ['PROJECT_QUOTA_EXCEEDED', 'PROJECT_PROVIDER_HOLD'].includes(resolution.state)
        && candidates.filter(candidate => candidate.enabled).every(candidate => candidate.provider === 'gemini'
          && candidate.configured && candidate.projectId && candidate.model && candidate.limits)
        && await this.quota.isAvailable();
      if (localProviderFailure) {
        capacityFailure = resolution.state === 'PROJECT_QUOTA_EXCEEDED' ? 'DAILY_QUOTA_EXCEEDED' : 'PROVIDER_HOLD';
      } else if (statelessBackup && (this.canUseBackupAfterCapacity(resolution.state) || (cutoverRoute && resolution.state === 'PROJECT_UNAVAILABLE')) && await this.quota.isAvailable()) {
        selectedProfile = statelessBackup;
      } else {
        throw new AiCapabilityError(!hydrogenOnly && (resolution.state === 'PROJECT_QUOTA_EXCEEDED' || resolution.state === 'GLOBAL_SPEND_SAFETY')
          ? 'QUOTA_EXCEEDED' : 'UNAVAILABLE');
      }
    }
    const profile = selectedProfile;
    if (forDispatch) await this.assertActorAccess(request, profile);
    if (pinDialogue) {
      if (!inDialogue(profile)) throw new AiCapabilityError('FORBIDDEN');
      this.qualificationOperatorProfile = profileIdentity(profile);
    }
    if (qualification && (profile.eligibilityState !== 'QUALIFICATION_ONLY' || profile.qualificationVersion !== qualification.version
      || profile.projectId !== qualification.projectId || profile.model !== qualification.model)) throw new AiCapabilityError('FORBIDDEN');
    if ((demo || study) && (!profile.freeTier || profile.provider !== 'gemini' || profile.pricing.requestMicros !== 0n
      || profile.pricing.inputMicrosPerMillion > BigInt(AI_POLICY.operator.budget.inputMicrosPerMillion)
      || profile.pricing.outputMicrosPerMillion > BigInt(AI_POLICY.operator.budget.outputMicrosPerMillion))) {
      throw new AiCapabilityError('FORBIDDEN');
    }
    const runtimeDeadlineMs = runtimeManifest ? Math.min(
      runtimeManifest.expiresAt !== undefined ? Date.parse(runtimeManifest.expiresAt) : Number.MAX_SAFE_INTEGER,
      this.qualificationBudget?.limits.expiresAtMs ?? Number.MAX_SAFE_INTEGER,
    ) : undefined;
    if (runtimeManifest) {
      if (runtimeDeadlineMs !== undefined && runtimeDeadlineMs !== Number.MAX_SAFE_INTEGER && this.now() >= runtimeDeadlineMs) {
        throw new AiCapabilityError('FORBIDDEN');
      }
      const maxFreeInputMicros = BigInt(AI_POLICY.operator.budget.inputMicrosPerMillion);
      const maxFreeOutputMicros = BigInt(AI_POLICY.operator.budget.outputMicrosPerMillion);
      if (runtimeManifest.freeTierOnly && (profile.freeTier !== true
        || profile.pricing.requestMicros > 0n
        || profile.pricing.inputMicrosPerMillion > maxFreeInputMicros
        || profile.pricing.outputMicrosPerMillion > maxFreeOutputMicros)) {
        throw new AiCapabilityError('FORBIDDEN');
      }
      if (provider === 'default' && runtimeManifest.pinnedRoute && (profile.model !== runtimeManifest.pinnedRoute.model
        || profile.projectId !== runtimeManifest.pinnedRoute.projectId
        || profile.profileVersion !== runtimeManifest.pinnedRoute.profileVersion)) {
        throw new AiCapabilityError('FORBIDDEN');
      }
    }
    if (routing && provider === 'default' && !hydrogenOnly && !cutoverRoute && (!profile.enabled || !profile.routingGroup || !profile.routingReason
      || profile.routingPolicyVersion !== routing.decision.policyVersion || profile.routingGroup !== routing.decision.group
      || !profile.quotaBucketId || !profile.qualificationVersion)) {
      throw new AiCapabilityError('UNAVAILABLE');
    }
    const routeConsentMatches = request.consent.profileVersion === profile.profileVersion && request.consent.termsVersion === profile.termsVersion;
    const backupConsentMatches = backupRoute && request.backupConsent?.profileVersion === profile.profileVersion
      && request.backupConsent.termsVersion === profile.termsVersion;
    if (!routeConsentMatches && !backupConsentMatches) {
      throw new AiCapabilityError('CONSENT_STALE');
    }
    if (profile.enabled) {
      const arm = this.qualificationRuntime?.manifest.qualificationArm;
      const maxDecisionOutputTokens = this.qualificationRuntime?.manifest.maxDecisionOutputTokens
        ?? this.qualificationBudget?.limits.maxDecisionOutputTokens;
      const qualificationOptions = arm !== undefined || maxDecisionOutputTokens !== undefined
        ? { ...(arm !== undefined ? { qualificationArm: arm } : {}),
            ...(maxDecisionOutputTokens !== undefined ? { maxOutputTokens: maxDecisionOutputTokens } : {}) }
        : undefined;
      try { prepared = profile.provider === 'groq' || profile.provider === 'deepseek' || profile.provider === 'vibi'
        ? this.groqAdapter.prepare(request, profile, qualificationOptions)
        : qualificationOptions ? this.registry.prepare(request, profile, qualificationOptions) : this.registry.prepare(request, profile); }
      catch (error) {
        if (error instanceof AiProviderInputError) throw new AiCapabilityError(error.code === 'POLICY_DENIED' ? 'FORBIDDEN' : 'INVALID_INPUT');
        throw new AiCapabilityError('INVALID_INPUT');
      }
    }
    const effectiveQualExpiresAt = Math.min(
      demo?.expiresAt ?? Number.MAX_SAFE_INTEGER,
      study?.grant.expiresAt ?? Number.MAX_SAFE_INTEGER,
      qualification ? Date.parse(qualification.expiresAt) : Number.MAX_SAFE_INTEGER,
      runtimeDeadlineMs ?? Number.MAX_SAFE_INTEGER,
      browser?.expiresAt ?? Number.MAX_SAFE_INTEGER,
      devSession?.definition.expiresAt ? devSession.expiresAt : Number.MAX_SAFE_INTEGER,
    );
    if (prepared && !forDispatch && profile.provider === 'gemini') {
      const prepareDeadline = Math.min(Date.parse(request.deadlineAt), this.now() + profile.timeoutMs,
        effectiveQualExpiresAt) - PROVIDER_SETTLEMENT_RESERVE_MS;
      try {
        this.transport.assertReady?.(profile, prepared.countTokensBody, 'COUNT_TOKENS', prepareDeadline);
        this.transport.assertReady?.(profile, prepared.generationBody, 'GENERATE', prepareDeadline);
      } catch { throw new AiCapabilityError('UNAVAILABLE'); }
    }
    const linkedFailover = linkedFailoverAllowed && (profile.provider === 'gemini'
      || ((profile.provider === 'groq' || profile.provider === 'deepseek') && Boolean(statelessBackup)));
    let failoverCandidates: ProviderProfile[] = [];
    if (linkedFailover && profile.enabled) {
      const ordered = this.orderTierFirstCandidates(candidates.filter((c) => c.enabled), startIndex);
      const selectedIndex = ordered.indexOf(profile);
      failoverCandidates = ordered.slice(selectedIndex + 1).filter(candidate => candidate.provider === 'gemini'
        && (hydrogenOnly
          ? candidate.model === profile.model && candidate.projectId !== profile.projectId
          : candidate.profileVersion === profile.profileVersion && candidate.termsVersion === profile.termsVersion));
      if (statelessBackup && statelessBackup.provider !== profile.provider
        && (request.consent.profileVersion === statelessBackup.profileVersion && request.consent.termsVersion === statelessBackup.termsVersion
          || request.backupConsent?.accepted === true && request.backupConsent.profileVersion === statelessBackup.profileVersion
            && request.backupConsent.termsVersion === statelessBackup.termsVersion)) {
        failoverCandidates.push(statelessBackup);
      }
    }
    return { request, payloadHash, authority, profile, ...(prepared ? { providerRequest: prepared } : {}), actorHash, demo, study,
      ...(capacityFailure ? { capacityFailure } : {}),
      ...(failoverCandidates.length > 0 ? { failoverCandidates } : {}),
      qualificationExpiresAt: effectiveQualExpiresAt !== Number.MAX_SAFE_INTEGER ? effectiveQualExpiresAt : undefined,
      skippedCandidates: resolution.candidates.filter(candidate => candidate.state !== 'AVAILABLE').slice(0, 4) };
  }

  private async assertOperationalBackup(caller: string, request: AiCapabilityRequest, owner: PersistedCapabilityOwner,
    authorizationId: string): Promise<void> {
    const grant = isRecord(owner.input) && isRecord(owner.input.backupConsent) ? owner.input.backupConsent : undefined;
    if (request.purpose === 'research-text') {
      const journal = researchExecutionJournalV1Schema.safeParse(owner.usageJournal);
      const claim = researchBackupClaimSchema.safeParse(journal.success ? journal.data.backupClaims['1->2'] : undefined);
      const routes = await this.governedCandidates('research-text', true, request.operation);
      const primary = routes.find(candidate => candidate.enabled && candidate.configured);
      const backup = await this.currentBackupServingProfile('research-text', request.operation, routes);
      const stepIntent = journal.success
        ? Object.values(journal.data.stepIntents).find((i) => i.requestId === request.requestId && i.providerKind === 'BACKUP')
        : undefined;
      if (
        caller !== 'ai-service' ||
        !owner.status ||
        !['QUEUED', 'PLANNING', 'COLLECTING', 'VERIFYING', 'SYNTHESIZING'].includes(owner.status) ||
        !request.resource ||
        !request.backupConsent ||
        grant?.accepted !== true ||
        grant.profileVersion !== request.backupConsent.profileVersion ||
        grant.termsVersion !== request.backupConsent.termsVersion ||
        !backup || request.backupConsent.profileVersion !== backup.profileVersion || request.backupConsent.termsVersion !== backup.termsVersion ||
        !journal.success ||
        journal.data.engine !== 'LANGGRAPH_V1' ||
        journal.data.activeInferenceEpoch !== 2 ||
        !claim.success ||
        claim.data.provider !== backup.provider ||
        !['CLAIMED', 'SETTLED'].includes(claim.data.state) ||
        !stepIntent
      ) {
        throw new AiCapabilityError('FORBIDDEN');
      }
      const source = await this.findRequest(caller, claim.data.sourceRequestId);
      const actorHash = createHash('sha256').update(owner.ownerId).digest('hex');
      const resourcePrefix = safeResourceRef({ ...request.resource, revision: undefined });
      const snapshot = isRecord(source?.routingSnapshot) ? source.routingSnapshot : undefined;
      if (
        source?.provider !== primary?.provider ||
        !['FAILED', 'UNKNOWN'].includes(source.status) ||
        source.capability !== 'research-text' ||
        snapshot?.developmentAuthorizationId !== authorizationId ||
        !source.ownerResourceRef?.startsWith(`${resourcePrefix}:`) ||
        !source.ownerResourceRef.endsWith(`:actor-${actorHash}`)
      ) {
        throw new AiCapabilityError('FORBIDDEN');
      }
      const proj = await this.getUsageProjection(caller, claim.data.sourceRequestId);
      if (
        !proj.providerFailure ||
        classifyInferenceFallback({
          switchConsumed: false,
          restartSafe: proj.dispatchCertainty === 'NOT_SENT',
          routeAuthorized: true,
          budgetReady: true,
          sourceHasResult: Boolean(parseStoredResult(source.result)?.payload),
          failure: {
            provider: proj.providerFailure.provider,
            origin: proj.providerFailure.errorOrigin === 'NETWORK' && proj.providerFailure.category === 'TRANSPORT_FAILURE'
              ? 'PROVIDER'
              : proj.providerFailure.errorOrigin ?? 'UNKNOWN',
            category: proj.providerFailure.category,
            httpStatus: proj.providerFailure.providerStatus,
            phase: proj.providerFailure.phase, dispatchCertainty: proj.dispatchCertainty,
          },
        }) !== 'ELIGIBLE'
      ) {
        throw new AiCapabilityError('FORBIDDEN');
      }
      return;
    }
    const operator = request.purpose === 'operator-decision';
    const stored = isRecord(operator ? owner.checkpoint : owner.usageJournal)
      ? (operator ? owner.checkpoint : owner.usageJournal) as Record<string, unknown> : undefined;
    const claim = inferenceFallbackV1Schema.safeParse(stored?.inferenceFallback);
    if (caller !== 'ai-service' || owner.status !== 'RUNNING' || !request.backupConsent || grant?.accepted !== true
      || grant.profileVersion !== request.backupConsent.profileVersion || grant.termsVersion !== request.backupConsent.termsVersion
      || request.resource?.revision !== owner.revision || !claim.success || claim.data.activeProvider !== 'groq'
      || claim.data.state !== 'RUNNING'
      || claim.data.activeRequestId !== request.requestId || claim.data.sourceRevision > owner.revision
      || (operator ? owner.kind !== 'GOAL_TO_SKILLS' || owner.currentOperationId !== null
        || stored?.pendingOwnerPrepare !== undefined || stored?.pendingAiRequestId !== request.requestId : stored?.version !== 3)) {
      throw new AiCapabilityError('FORBIDDEN');
    }
    const source = await this.findRequest(caller, claim.data.sourceRequestId);
    const actorHash = createHash('sha256').update(owner.ownerId).digest('hex');
    const resourcePrefix = safeResourceRef({ ...request.resource, revision: undefined });
    const snapshot = isRecord(source?.routingSnapshot) ? source.routingSnapshot : undefined;
    if (source?.provider !== 'gemini' || !['FAILED', 'UNKNOWN'].includes(source.status) || source.capability !== request.purpose
      || snapshot?.developmentAuthorizationId !== authorizationId
      || !source.ownerResourceRef?.startsWith(`${resourcePrefix}:`) || !source.ownerResourceRef.endsWith(`:actor-${actorHash}`)) {
      throw new AiCapabilityError('FORBIDDEN');
    }
    const { providerFailure, dispatchCertainty } = await this.getUsageProjection(caller, claim.data.sourceRequestId);
    if (!providerFailure || classifyInferenceFallback({ switchConsumed: false, restartSafe: true, routeAuthorized: true,
      budgetReady: true, sourceHasResult: Boolean(parseStoredResult(source.result)?.payload), failure: {
        provider: providerFailure.provider,
        origin: providerFailure.errorOrigin === 'NETWORK' && providerFailure.category === 'TRANSPORT_FAILURE'
          ? 'PROVIDER' : providerFailure.errorOrigin ?? 'UNKNOWN',
        category: providerFailure.category, httpStatus: providerFailure.providerStatus,
        phase: providerFailure.phase, dispatchCertainty,
      } }) !== 'ELIGIBLE') throw new AiCapabilityError('FORBIDDEN');
  }

  private async assertQualificationManifest(request: AiCapabilityRequest, scope: {
    runId: string; actorId: string; resource: { kind: string; id: string; revision?: number }; requestId: string; mode: 'CHECK' | 'LIVE';
  } | undefined, forDispatch: boolean, owner: PersistedCapabilityOwner | undefined, ownerId?: string): Promise<void> {
    const runtime = this.qualificationRuntime;
    const qualificationScoped = Boolean(runtime || request.routingQualificationV1 || scope);
    if (qualificationScoped && (!owner || request.resource?.revision !== owner.revision
      || request.purpose === 'operator-decision' && request.provenance.actorId !== owner.ownerId)) throw new AiCapabilityError('FORBIDDEN');
    if (!runtime) {
      if (scope) throw new AiCapabilityError('FORBIDDEN');
      return;
    }
    const { manifest, mode } = runtime;
    if (manifest.scope === 'OPERATOR_ONLY' && request.purpose !== 'operator-decision') throw new AiCapabilityError('FORBIDDEN');
    if (mode === 'CHECK' && forDispatch) throw new AiCapabilityError('FORBIDDEN');
    if (!owner || owner.ownerId !== manifest.actorId || !ownerId || ownerId !== manifest.actorId) throw new AiCapabilityError('FORBIDDEN');
    if (manifest.qualificationProvider === 'DEEPSEEK') {
      const input = isRecord(request.input) ? request.input : undefined;
      const refs = input?.sourceRefs;
      const consent = manifest.admissions?.operator?.consent;
      if (request.purpose !== 'operator-decision' || request.inputSchema !== 'operator.decision.v1'
        || request.dataPolicy !== 'GENERAL' || request.backupConsent || !consent
        || request.consent.profileVersion !== consent.profileVersion || request.consent.termsVersion !== consent.termsVersion
        || !Array.isArray(refs) || refs.some(ref => typeof ref !== 'string'
          || !(ref.startsWith('ROADMAP:') && manifest.publicRoadmapIds?.includes(ref.slice(8))
            || ref.startsWith('ITEM:') || ref.startsWith('SOURCE:')))) throw new AiCapabilityError('FORBIDDEN');
    }
    let expectedRequestId: string | undefined;
    if (request.purpose === 'operator-decision' && owner.requestId === manifest.requestIds.operator) {
      const pendingId = isRecord(owner.checkpoint) && typeof owner.checkpoint.pendingAiRequestId === 'string'
        ? owner.checkpoint.pendingAiRequestId : undefined;
      const attemptCount = await this.prisma.learningOperatorUsageAttempt.count({ where: { taskId: request.resource!.id } });
      const decisionNumber = Math.max((owner.decisionCount ?? 0) + 1, attemptCount + 1);
      expectedRequestId = pendingId ?? capabilityRequestId(`nexedu.operator-capability.v1\0${request.resource!.id}\0${decisionNumber}`);
    } else if (request.purpose === 'companion-text' && manifest.requestIds.companion.includes(owner.requestId)
      && owner.conversationRequestId === manifest.requestIds.conversationCreate) {
      const input = isRecord(request.input) ? request.input : {};
      const phase = request.inputSchema === 'companion.read.v1' && ['DECIDE', 'REFINE', 'SYNTHESIZE', 'INITIAL_ADVANCED'].includes(String(input.phase))
        ? String(input.phase) : undefined;
      if (request.backupConsent) {
        const storedInput = isRecord(owner.input) ? owner.input : undefined;
        const storedGrant = isRecord(storedInput?.backupConsent) ? storedInput.backupConsent : undefined;
        const journal = isRecord(owner.usageJournal) ? owner.usageJournal : undefined;
        const claim = inferenceFallbackV1Schema.safeParse(journal?.inferenceFallback);
        const currentProfile = await this.getBackupConsentProfile('companion-text', ['ai:companion:use']);
        const sourceRow = claim.success ? await this.findRequest('ai-service', claim.data.sourceRequestId) : undefined;
        let sourceProjection: AiUsageProjection | undefined;
        if (claim.success && sourceRow) {
          try { sourceProjection = await this.getUsageProjection('ai-service', claim.data.sourceRequestId); }
          catch { sourceProjection = undefined; }
        }
        const failure = sourceProjection?.providerFailure;
        const failureOrigin = failure?.errorOrigin === 'NETWORK' && failure.category === 'TRANSPORT_FAILURE'
          ? 'PROVIDER' : failure?.errorOrigin;
        const sourceHasResult = Boolean(sourceRow?.status === 'SETTLED'
          || sourceRow?.result && isRecord(sourceRow.result) && isRecord(sourceRow.result.payload));
        const eligibleSource = classifyInferenceFallback({ switchConsumed: false, restartSafe: true,
          routeAuthorized: Boolean(currentProfile && storedGrant?.accepted === true
            && storedGrant.profileVersion === currentProfile.profileVersion && storedGrant.termsVersion === currentProfile.termsVersion
            && request.backupConsent.accepted === true && request.backupConsent.profileVersion === currentProfile.profileVersion
            && request.backupConsent.termsVersion === currentProfile.termsVersion), budgetReady: true, sourceHasResult,
          failure: failure ? { provider: failure.provider, origin: failureOrigin ?? 'UNKNOWN', category: failure.category,
            httpStatus: failure.providerStatus } : undefined }) === 'ELIGIBLE';
        if (!claim.success || !eligibleSource || !sourceRow || sourceRow.provider !== 'gemini'
          || claim.data.state !== 'RUNNING' || claim.data.sourceRevision > owner.revision
          || claim.data.activeRequestId !== request.requestId || !claim.data.backupRequestIds.includes(request.requestId)
          || !storedGrant || storedGrant.accepted !== true || storedGrant.profileVersion !== request.backupConsent.profileVersion
          || storedGrant.termsVersion !== request.backupConsent.termsVersion
          || journal?.version !== 3 || request.inputSchema !== 'companion.generation.v1' || phase !== undefined) {
          throw new AiCapabilityError('FORBIDDEN');
        }
        expectedRequestId = claim.data.activeRequestId;
      } else {
        expectedRequestId = phase
          ? capabilityRequestId(`nexedu.companion-read.v1\0${manifest.actorId}\0${request.resource!.id}\0${phase}`)
          : capabilityRequestId(`nexedu.companion-capability.v1\0${manifest.actorId}\0${request.resource!.id}`);
      }
    }
    if (!expectedRequestId || request.requestId !== expectedRequestId) throw new AiCapabilityError('FORBIDDEN');
    if (scope && (scope.runId !== manifest.runId || scope.actorId !== manifest.actorId || scope.mode !== mode
      || scope.requestId !== request.requestId || scope.resource.kind !== request.resource?.kind
      || scope.resource.id !== request.resource.id || scope.resource.revision !== request.resource.revision)) throw new AiCapabilityError('FORBIDDEN');
    const resources = manifest.resources;
    if (resources) {
      const turnIds = resources.turnIds;
      const resourceId = request.purpose === 'operator-decision' ? resources.taskId
        : turnIds?.[manifest.requestIds.companion.indexOf(owner.requestId)];
      if (resourceId !== undefined && request.resource?.id !== resourceId) throw new AiCapabilityError('FORBIDDEN');
    }
  }

  private async authorizeResearchDemo(request: AiCapabilityRequest, owner: PersistedCapabilityOwner | undefined,
    callerService: string, provider: string, db: Prisma.TransactionClient): Promise<ResearchDemoGrant | undefined> {
    const grant = researchDemoGrant();
    const research = request.purpose === 'research-text';
    const input = isRecord(request.input) ? request.input : {};
    const context = research ? [] : companionGenerationInputSchema.safeParse(input).data?.researchContext ?? [];
    const scoped = grant && (owner?.conversationId === grant.definition.conversationId
      || owner?.requestId === grant.definition.researchRequestId || owner?.requestId === grant.definition.followUpRequestId);
    let graph = research && (['research.plan.v2', 'research.next-action.v1'].includes(request.inputSchema)
      || isRecord(owner?.usageJournal) && owner.usageJournal.engine === 'LANGGRAPH_V1');
    if (!research && !scoped && context.length) {
      const joined = await db.researchTask.findMany({ where: { id: { in: context.map(item => item.childTaskId) } },
        select: { usageJournal: true } });
      graph = joined.some(task => isRecord(task.usageJournal) && task.usageJournal.engine === 'LANGGRAPH_V1');
    }
    if (!graph && !scoped) return undefined;
    if (!grant && developmentSession()?.definition.operational) return undefined;
    const now = this.now();
    if (!grant || !owner || isExtendedPublishersEnabled() || owner.profileVersion !== request.consent.profileVersion
      || owner.termsVersion !== request.consent.termsVersion || !allowsDemoDispatch(grant, {
      ...request, ...owner, conversationId: owner.conversationId ?? null, callerService, provider,
    }, now)) throw new AiCapabilityError('FORBIDDEN');
    const definition = grant.definition;
    if (research) {
      if (!graph || owner.sourcePolicyVersion !== definition.sourcePolicyVersion
        || definition.sourcePolicyVersion !== PUBLISHER_INDEX_POLICY_VERSION
        || !isRecord(owner.input) || owner.input.researchMode !== 'APP_BLUEPRINT'
        || serviceBodyHash(owner.input) !== definition.researchInputHash || input.goal !== owner.input.goal
        || input.researchMode !== 'APP_BLUEPRINT') throw new AiCapabilityError('FORBIDDEN');
      if (request.inputSchema === 'research.next-action.v1') {
        const journal = researchExecutionJournalV1Schema.safeParse(owner.usageJournal);
        const observations = z.array(z.object({ evidenceId: z.string(), excerpt: z.string().optional() }).passthrough()).safeParse(input.evidence);
        const candidates = z.array(z.object({ candidateId: z.string(), path: z.string() }).passthrough()).safeParse(input.candidates);
        if (!journal.success || !observations.success || !candidates.success || observations.data.some(projection => {
          const ref = journal.data.evidenceRefs?.find(item => item.evidenceId === projection.evidenceId);
          return !ref || !isResearchEvidenceProviderExportable(ref, now) || projection.excerpt !== ref.excerpt?.slice(0, 400);
        }) || candidates.data.some(projection => {
          const ref = journal.data.candidateRefs?.find(item => item.candidateId === projection.candidateId);
          const source = ref && matchApprovedPublisherUrl(ref.normalizedUrl);
          return !source?.allowProviderExport || new URL(source.normalizedUrl).pathname !== projection.path;
        })) throw new AiCapabilityError('FORBIDDEN');
      }
      if (request.inputSchema === 'research.synthesize.v1') {
        const evidence = z.array(researchEvidenceV1Schema).max(RESEARCH_GRAPH_BOUNDS.maxSources).safeParse(input.evidencePacket);
        if (!evidence.success || evidence.data.some(item => !isResearchEvidenceProviderExportable(item, now))) {
          throw new AiCapabilityError('FORBIDDEN');
        }
      }
    } else {
      if (!isRecord(owner.input) || owner.input.text !== definition.followUpText
        || owner.input.contextRefs !== undefined || owner.input.imageRefs !== undefined || owner.input.mode === 'PRACTICE'
        || request.inputSchema !== 'companion.generation.v1' || input.query !== definition.followUpText
        || input.actionOptions !== undefined || input.readView !== undefined || context.length !== 1
        || !Array.isArray(input.messages) || input.messages.length > 0 || !Array.isArray(input.passages) || input.passages.length > 0) {
        throw new AiCapabilityError('FORBIDDEN');
      }
      const task = await db.researchTask.findUnique({ where: { ownerId_requestId: {
        ownerId: definition.actorId, requestId: definition.researchRequestId,
      } }, select: { id: true, status: true, handoffStatus: true, resultHash: true, workflowEpoch: true, conversationId: true,
        evidence: true, workingExpiresAt: true, usageJournal: true, sourcePolicyVersion: true, input: true } });
      const item = context[0]!;
      const evidence = z.array(researchEvidenceV1Schema).max(RESEARCH_GRAPH_BOUNDS.maxSources).safeParse(task?.evidence);
      if (!task || task.id !== item.childTaskId || task.resultHash !== item.resultHash || task.workflowEpoch !== item.workflowEpoch
        || task.conversationId !== definition.conversationId || task.handoffStatus !== 'JOINED'
        || !['COMPLETED', 'PARTIAL'].includes(task.status)
        || task.workingExpiresAt.getTime() <= now || !isRecord(task.usageJournal) || task.usageJournal.engine !== 'LANGGRAPH_V1'
        || task.sourcePolicyVersion !== definition.sourcePolicyVersion || serviceBodyHash(task.input) !== definition.researchInputHash
        || !evidence.success || evidence.data.some(ref => !isResearchEvidenceProviderExportable(ref, now))) throw new AiCapabilityError('FORBIDDEN');
    }
    return grant;
  }

  private async authorizeResearchStudy(
    request: AiCapabilityRequest,
    owner: PersistedCapabilityOwner | undefined,
    callerService: string,
    provider: string,
    _db: Prisma.TransactionClient,
  ): Promise<{ grant: ResearchStudyGrant; grantHash: string; studyCase: ResearchStudyCase } | undefined> {
    const now = this.now();
    const rawStudyEnv = process.env.NEXEDU_AGENT_RESEARCH_STUDY_GRANT_JSON;
    const grant = researchStudyGrant(process.env, now);
    const input = isRecord(request.input) ? request.input : {};
    const hasStudySynthesis = request.inputSchema === 'research.synthesize.v1' && input.criterionStudy !== undefined;

    if (rawStudyEnv === undefined) {
      if (hasStudySynthesis) throw new AiCapabilityError('FORBIDDEN');
      return undefined;
    }
    if (!grant || hasStudySynthesis && request.purpose !== 'research-text') throw new AiCapabilityError('FORBIDDEN');
    if (request.purpose !== 'research-text' || provider !== 'default' || !owner
      || owner.ownerId !== grant.definition.actorId) throw new AiCapabilityError('FORBIDDEN');

    const inputHash = isRecord(owner.input) ? serviceBodyHash(owner.input) : undefined;
    const studyCase = grant.definition.cases.find(
      (c) =>
        c.researchRequestId === owner.requestId &&
        c.conversationId === owner.conversationId &&
        c.researchInputHash === inputHash,
    );
    // A configured study process dispatches only its exact manifest cases.
    if (!studyCase) throw new AiCapabilityError('FORBIDDEN');

    const phase = request.inputSchema === 'research.plan.v2'
      ? 'PLAN'
      : request.inputSchema === 'research.next-action.v1'
        ? 'DECIDE'
        : request.inputSchema === 'research.synthesize.v1'
          ? 'SYNTH'
          : undefined;
    if (
      callerService !== 'ai-service' ||
      provider !== 'default' ||
      Boolean(request.backupConsent) ||
      request.dataPolicy !== 'GENERAL' ||
      isExtendedPublishersEnabled() ||
      owner.sourcePolicyVersion !== grant.definition.sourcePolicyVersion ||
      !isRecord(owner.input) ||
      owner.input.researchMode !== 'TECH_DECISION' ||
      owner.input.versionConstraint !== studyCase.versionConstraint ||
      input.researchMode !== 'TECH_DECISION' ||
      input.goal !== owner.input.goal ||
      owner.profileVersion !== request.consent.profileVersion ||
      owner.termsVersion !== request.consent.termsVersion ||
      request.consent.accepted !== true ||
      request.consent.profileVersion !== grant.definition.route.profileVersion ||
      request.consent.termsVersion !== grant.definition.route.termsVersion ||
      Boolean(studyCase.logicalInputHash && studyCase.logicalInputHash !== researchStudyLogicalInputHash(owner.input)) ||
      studyCase.cohort === 'NATURAL' && (!isRecord(owner.input)
        || owner.input.asOf !== studyCase.asOf.slice(0, 10)
        || studyCase.logicalInputHash !== researchStudyLogicalInputHash(owner.input)) ||
      !phase ||
      phase === 'SYNTH' && input.asOf !== studyCase.asOf ||
      !grant.definition.phaseAllowlist.includes(phase) ||
      !owner.acceptedAt ||
      owner.acceptedAt.getTime() < grant.startsAt ||
      now >= grant.expiresAt
    ) {
      throw new AiCapabilityError('FORBIDDEN');
    }

    if (request.inputSchema === 'research.synthesize.v1') {
      const evidence = z.array(researchEvidenceV1Schema).max(RESEARCH_GRAPH_BOUNDS.maxSources).safeParse(input.evidencePacket);
      if (!evidence.success || evidence.data.some((item) => !isResearchEvidenceProviderExportable(item, now))) {
        throw new AiCapabilityError('FORBIDDEN');
      }
      if (studyCase.variant === 'ASSESS') {
        if (
          !isRecord(input.criterionStudy) ||
          input.criterionStudy.caseId !== studyCase.caseId ||
          input.criterionStudy.inputHash !== studyCase.researchInputHash ||
          serviceBodyHash(input.criterionStudy.options) !== serviceBodyHash(studyCase.options) ||
          serviceBodyHash(input.criterionStudy.criteria) !== serviceBodyHash(studyCase.criteria)
        ) {
          throw new AiCapabilityError('FORBIDDEN');
        }
      } else if (input.criterionStudy !== undefined) {
        throw new AiCapabilityError('FORBIDDEN');
      }
    }

    return { grant, grantHash: grant.grantHash, studyCase };
  }

  private async persistedCapabilityOwner(request: AiCapabilityRequest, db: Prisma.TransactionClient = this.prisma): Promise<PersistedCapabilityOwner | undefined> {
    if (request.purpose === 'companion-text' && request.resource?.kind === 'COMPANION_TURN'
    ) {
      if (request.provenance.turnId !== request.resource.id) throw new AiCapabilityError('FORBIDDEN');
      const turn = await db.learningCompanionTurn.findUnique({ where: { id: request.resource.id },
        select: { ownerId: true, requestId: true, revision: true, conversationId: true, input: true, usageJournal: true, acceptedAt: true, status: true,
          conversation: { select: { ownerId: true, requestId: true, acceptedAt: true, profileVersion: true, termsVersion: true } } } });
      if (turn?.ownerId && turn.ownerId === turn.conversation?.ownerId && turn.conversationId === request.provenance.conversationId
        && (!request.provenance.actorId || request.provenance.actorId === turn.ownerId)) return { ownerId: turn.ownerId, requestId: turn.requestId,
          revision: turn.revision, status: turn.status,
          conversationId: turn.conversationId, conversationRequestId: turn.conversation.requestId, input: turn.input, usageJournal: turn.usageJournal,
          profileVersion: turn.conversation.profileVersion, termsVersion: turn.conversation.termsVersion,
          acceptedAt: turn.acceptedAt, conversationCreatedAt: turn.conversation.acceptedAt };
      throw new AiCapabilityError('FORBIDDEN');
    }
    if (request.purpose === 'operator-decision' && request.resource?.kind === 'OPERATOR_TASK'
    ) {
      if (request.provenance.taskId !== request.resource.id) throw new AiCapabilityError('FORBIDDEN');
      const task = await this.prisma.learningOperatorTask.findUnique({ where: { id: request.resource.id },
        select: { ownerId: true, requestId: true, taskRevision: true, decisionCount: true, checkpoint: true, payload: true, acceptedAt: true,
          status: true, kind: true, currentOperationId: true } });
      if (task?.ownerId && (!request.provenance.actorId || request.provenance.actorId === task.ownerId)) return { ownerId: task.ownerId,
        requestId: task.requestId, revision: task.taskRevision, decisionCount: task.decisionCount, checkpoint: task.checkpoint, input: task.payload,
        acceptedAt: task.acceptedAt, status: task.status, kind: task.kind, currentOperationId: task.currentOperationId };
      throw new AiCapabilityError('FORBIDDEN');
    }
    if (request.purpose === 'research-text' && request.resource?.kind === 'RESEARCH_TASK') {
      if (request.provenance.taskId !== request.resource.id) throw new AiCapabilityError('FORBIDDEN');
      const task = await db.researchTask.findUnique({
        where: { id: request.resource.id },
        select: { ownerId: true, requestId: true, revision: true, acceptedAt: true, status: true, usageJournal: true, input: true,
          conversationId: true, sourcePolicyVersion: true, profileVersion: true, termsVersion: true },
      });
      if (task?.ownerId && (!request.provenance.actorId || request.provenance.actorId === task.ownerId)) {
        return {
          ownerId: task.ownerId,
          requestId: task.requestId,
          revision: task.revision,
          acceptedAt: task.acceptedAt,
          status: task.status,
          usageJournal: task.usageJournal,
          input: task.input,
          conversationId: task.conversationId,
          sourcePolicyVersion: task.sourcePolicyVersion,
          profileVersion: task.profileVersion,
          termsVersion: task.termsVersion,
        };
      }
      throw new AiCapabilityError('FORBIDDEN');
    }
    return undefined;
  }

  async getCapabilityRequest(callerService: string, capabilityValue: string, requestId: string, scopes: readonly string[]): Promise<AiRequestView> {
    const capability = aiCapabilitySchema.safeParse(capabilityValue);
    if (!capability.success || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/iu.test(requestId)
      || !/^[a-z0-9][a-z0-9._:-]{0,119}$/u.test(callerService)) {
      throw new AiCapabilityError('INVALID_INPUT');
    }
    const row = await this.findRequest(callerService, requestId);
    if (!row) throw new AiCapabilityError('NOT_FOUND');
    if (row.capability !== capability.data) throw new AiCapabilityError('FORBIDDEN');
    if (!scopes.includes(capabilityScope(capability.data))) throw new AiCapabilityError('FORBIDDEN');
    return this.linkedResult(row);
  }

  async getUsageProjection(callerService: string, requestId: string): Promise<AiUsageProjection> {
    const row = await this.findRequest(callerService, requestId);
    if (!row) throw new AiCapabilityError('NOT_FOUND');
    const related = await this.linkedRequests(row);
    const perRequest = await Promise.all(related.map(item => this.prisma.aiProviderAttempt.findMany({
      where: { requestRowId: item.id }, orderBy: { attemptNumber: 'asc' },
    })));
    const attempts = perRequest.flat();
    const terminal = related.at(-1)!;
    let reserved = 0n;
    let actual = 0n;
    let inputTokens = 0;
    let outputTokens = 0;
    let hasGenerateTokens = false;
    const generateAttempts = attempts.filter((attempt) => attempt.phase === 'GENERATE');
    const generateDispatchState = aggregateDispatchCertainty(generateAttempts);
    const generateOutcomeUnknown = terminal.status === 'UNKNOWN' && generateAttempts.some((attempt) => attempt.dispatchState === 'UNKNOWN');
    const dispatchCertainty = aggregateDispatchCertainty(attempts);
    const providerFailure = perRequest.at(-1)!.filter((attempt) => attempt.dispatchState === 'UNKNOWN'
      || attempt.dispatchState === 'NOT_SENT' && typeof attempt.outcome === 'string' && attempt.outcome.startsWith('GEMINI_PRE_DISPATCH_'))
      .map((attempt) => providerFailureDiagnostic(attempt.phase, attempt.outcome, terminal.provider)).filter((failure) => failure !== undefined).at(-1);
    for (const attempt of attempts) {
      if (attempt.phase === 'GENERATE' && ['RESERVED', 'DISPATCHING', 'UNKNOWN', 'SETTLED'].includes(attempt.dispatchState)) {
        hasGenerateTokens = true;
        inputTokens += attempt.dispatchState === 'SETTLED'
          ? (attempt.observedInputTokens ?? attempt.reservedInputTokens ?? 0)
          : Math.max(attempt.reservedInputTokens ?? 0, attempt.observedInputTokens ?? 0);
        outputTokens += attempt.dispatchState === 'SETTLED'
          ? (attempt.observedOutputTokens ?? attempt.reservedOutputTokens ?? 0)
          : Math.max(attempt.reservedOutputTokens ?? 0, attempt.observedOutputTokens ?? 0);
      }
      if (attempt.phase === 'GENERATE' && ['RESERVED', 'DISPATCHING', 'UNKNOWN'].includes(attempt.dispatchState)) reserved += attempt.reservedUsdMicros;
      if (attempt.phase === 'GENERATE' && ['SETTLED', 'UNKNOWN'].includes(attempt.dispatchState) && attempt.observedUsdMicros !== null) {
        actual += attempt.observedUsdMicros;
      }
    }
    const physicalPhases = attempts.flatMap((attempt): NonNullable<AiUsageProjection['physicalPhases']> => {
      if (attempt.phase !== 'COUNT_TOKENS' && attempt.phase !== 'GENERATE'
        || !['SETTLED', 'DISPATCHING', 'UNKNOWN'].includes(attempt.dispatchState)) return [];
      const certainty = attemptDispatchCertainty(attempt);
      return certainty === 'NOT_SENT' ? [] : [{ attemptId: attempt.attemptId, phase: attempt.phase, state: certainty }];
    });
    const hasCostProvenance = terminal.provider === 'vibi' || terminal.provider === 'deepseek';
    const completionOutcome = hasCostProvenance
      ? perRequest.at(-1)!.filter(attempt => attempt.phase === 'GENERATE').at(-1)?.outcome ?? '' : '';
    const costBasis = /\|COST=(REPORTED|ESTIMATED)(?:\||$)/u.exec(completionOutcome)?.[1];
    const cachedTokens = /\|CACHED=(\d+)(?:\||$)/u.exec(completionOutcome)?.[1];
    const reasoningTokens = /\|REASONING=(\d+)(?:\||$)/u.exec(completionOutcome)?.[1];
    return { attemptIds: attempts.map((attempt) => attempt.attemptId), physicalPhases, reservedUsdMicros: reserved.toString(),
      actualUsdMicros: actual.toString(),
      ...(hasCostProvenance ? { costBasis: costBasis === 'REPORTED' || costBasis === 'ESTIMATED' ? costBasis : 'MISSING' } : {}),
      ...(cachedTokens === undefined ? {} : { cachedTokens: Number(cachedTokens) }),
      ...(reasoningTokens === undefined ? {} : { reasoningTokens: Number(reasoningTokens) }),
      ...(hasGenerateTokens ? { inputTokens, outputTokens } : {}),
      generateDispatchState, dispatchCertainty,
      ...(generateOutcomeUnknown ? { generateOutcomeUnknown: true } : {}), ...(providerFailure ? { providerFailure } : {}) };
  }

  private assertCaller(callerService: string, request: AiCapabilityRequest, scopes: readonly string[]): void {
    if (!/^[a-z0-9][a-z0-9._:-]{0,119}$/u.test(callerService) || !scopes.includes(capabilityScope(request.purpose))) {
      throw new AiCapabilityError('FORBIDDEN');
    }
    if (request.provenance.requestId && request.provenance.requestId !== request.requestId) throw new AiCapabilityError('INVALID_INPUT');
  }

  private assertProvenance(callerService: string, request: AiCapabilityRequest): void {
    const source = request.provenance.source;
    if (source === 'SYSTEM' && callerService === 'ai-service') return;
    const expected = request.purpose === 'creator-metadata' || request.purpose === 'creator-metadata-titles' || request.purpose === 'draft-assistance'
      ? 'COURSE_FACADE' : 'LEARNING_FACADE';
    const resourceKinds: Record<AiCapability, string[]> = {
      'creator-metadata': ['COURSE', 'DRAFT_PROPOSAL'], 'creator-metadata-titles': ['COURSE', 'DRAFT_PROPOSAL'],
      'career-intelligence': ['CAREER_PROFILE'], 'draft-assistance': ['DRAFT_PROPOSAL'],
      'companion-text': ['COMPANION_TURN'], 'operator-decision': ['OPERATOR_TASK'], 'research-text': ['RESEARCH_TASK'],
    };
    if (source !== expected || !request.resource || !resourceKinds[request.purpose].includes(request.resource.kind)) throw new AiCapabilityError('FORBIDDEN');
  }

  private assertDataPolicy(callerService: string, request: AiCapabilityRequest): void {
    if (request.dataPolicy === 'LOCAL_ONLY') throw new AiCapabilityError('FORBIDDEN');
    if (request.purpose === 'operator-decision') {
      const input = isRecord(request.input) ? request.input : undefined;
      const checkpoint = input && isRecord(input.checkpoint) ? input.checkpoint : undefined;
      const observations = checkpoint && Array.isArray(checkpoint.observations) ? checkpoint.observations : [];
      const sourceRefs = input && Array.isArray(input.sourceRefs) ? input.sourceRefs : [];
      const hasOwnedRead = sourceRefs.some((ref) => typeof ref === 'string' && ref.startsWith('MY_ROADMAP:'))
        || observations.some((row) => isRecord(row) && row.name === 'read_owned_roadmap');
      if (!hasOwnedRead && request.dataPolicy === 'GENERAL') return;
      if (callerService !== 'ai-service' || request.dataPolicy !== 'OWNER_SCOPED_READ'
        || request.inputSchema !== 'operator.decision.v1' || request.provenance.source !== 'SYSTEM'
        || !request.provenance.actorId || !request.provenance.requestId || request.provenance.requestId !== request.requestId
        || request.provenance.taskId !== request.resource?.id || request.resource?.kind !== 'OPERATOR_TASK'
        || !hasSafeOperatorEditRead(request)) throw new AiCapabilityError('FORBIDDEN');
      return;
    }
    const readInput = request.inputSchema === 'companion.read.v1'
      ? companionReadDecisionInputV1Schema.safeParse(request.input)
      : undefined;
    if (request.inputSchema === 'companion.read.v1' && !readInput?.success) throw new AiCapabilityError('FORBIDDEN');
    const legacyCompanionInput = request.inputSchema === 'companion.generation.v1'
      ? companionGenerationInputSchema.safeParse(request.input)
      : undefined;

    const input = readInput?.success ? readInput.data : undefined;
    const ownerPages = input?.observations.flatMap(({ page }) =>
      page.status === 'OK' || page.status === 'NO_MATCH' ? [page.provenance] : []).filter(({ owner }) => owner === 'LEARNING') ?? [];
    const hasOwnedView = input?.generation.readView?.candidates.some(({ scope }) => scope === 'OWNED')
      || legacyCompanionInput?.success && legacyCompanionInput.data.readView?.candidates.some(({ scope }) => scope === 'OWNED')
      || false;
    const hasPrivateDerivedPassage = [...(input?.generation.passages ?? []), ...(legacyCompanionInput?.success
      ? legacyCompanionInput.data.passages : [])]
      .some((passage) => passage.target.kind === 'CONTEXT' && passage.target.ref.kind === 'MY_ROADMAP');
    const hasOwnerProjection = ownerPages.length > 0;
    if (request.dataPolicy === 'GENERAL') {
      if (hasOwnedView || hasOwnerProjection || hasPrivateDerivedPassage) throw new AiCapabilityError('FORBIDDEN');
      return;
    }

    if (callerService !== 'ai-service' || request.purpose !== 'companion-text' || request.inputSchema !== 'companion.read.v1'
      || request.resource?.kind !== 'COMPANION_TURN' || request.provenance.source !== 'SYSTEM'
      || !request.provenance.actorId || !request.provenance.conversationId
      || request.provenance.turnId !== request.resource.id || request.provenance.requestId !== request.requestId
      || !input || !hasOwnerProjection
      || ownerPages.some(({ exportDisposition }) => exportDisposition !== 'OWNER_SCOPED_READ')) {
      throw new AiCapabilityError('FORBIDDEN');
    }

    const authorizedRefs = new Set(ownerPages.flatMap(({ entityRefs }) => entityRefs
      .filter((ref) => ref.kind === 'MY_ROADMAP').map(({ id }) => id)));
    if (input.displayedRefs.some((ref) => ref.kind === 'MY_ROADMAP' && !authorizedRefs.has(ref.id))
      || input.generation.readView?.candidates.some((candidate) => candidate.scope === 'OWNED' && !authorizedRefs.has(candidate.id))) {
      throw new AiCapabilityError('FORBIDDEN');
    }
  }

  private async authority(): Promise<Authority | null> {
    return await this.prisma.aiRuntimeAuthority.findUnique({
      where: { id: 'ai' },
      select: { generation: true, state: true, backgroundTransportLane: true, quotaCheckpoint: true },
    }) as Authority | null;
  }

  private async findRequest(callerService: string, requestId: string): Promise<any | null> {
    return this.prisma.aiProviderRequest.findUnique({ where: { callerService_requestId: { callerService, requestId } }, include: { attempts: true } });
  }

  private async createRequest(callerService: string, request: AiCapabilityRequest, payloadHash: string, profile: ProviderProfile,
    authority: Authority, now: Date, actorHash?: string, skippedCandidates: Array<{ alias: string; state: CapacityState }> = [],
    capacityFailure?: 'PROVIDER_HOLD' | 'DAILY_QUOTA_EXCEEDED', demo?: ResearchDemoGrant,
    study?: { grant: ResearchStudyGrant; grantHash: string; studyCase: ResearchStudyCase },
    linked?: { parentId: string; rootRequestId: string; allowUncertainBackup?: boolean },
    vibiGrant?: VibiQualificationGrant, vibiResearch?: VibiResearchTaskAuthorization): Promise<{ created: true; request: any } | { created: false; request: any }> {
    try {
      const created = await this.prisma.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT id FROM ai_runtime_authorities WHERE id = 'ai' FOR UPDATE`;
        const current = await tx.aiRuntimeAuthority.findUnique({ where: { id: 'ai' }, select: { generation: true, state: true, quotaCheckpoint: true } });
        if (!current || current.generation !== authority.generation || current.state !== 'ACTIVE') throw new AiCapabilityError('UNAVAILABLE');
        if (vibiGrant) {
          const { cases, grantId } = vibiGrant.definition;
          const index = cases.findIndex(entry => entry.requestId === request.requestId);
          const previous = await tx.aiProviderRequest.findMany({
            where: { callerService, routingSnapshot: { path: ['vibiQualificationGrantId'], equals: grantId } },
            select: { requestId: true, model: true, status: true, routingSnapshot: true },
          });
          const grantHash = serviceBodyHash(vibiGrant);
          if (index < 0 || previous.length !== index || cases.slice(0, index).some(entry => !previous.some(prior =>
            prior.requestId === entry.requestId && prior.model === entry.model && prior.status === 'SETTLED'
            && isRecord(prior.routingSnapshot) && prior.routingSnapshot.vibiQualificationGrantHash === grantHash))) {
            throw new AiCapabilityError('FORBIDDEN');
          }
        }
        if (linked) {
          const parent = await tx.aiProviderRequest.findUnique({ where: { id: linked.parentId },
            select: { status: true, routingSnapshot: true, dispatchGeneration: true, callerService: true, capability: true, inputHash: true } });
          const parentSnapshot = isRecord(parent?.routingSnapshot) ? parent.routingSnapshot : {};
          if (!parent || parent.dispatchGeneration !== authority.generation
            || parent.status !== 'FAILED'
            || parent.callerService !== callerService || parent.capability !== request.purpose || parent.inputHash !== payloadHash
            || parentSnapshot.fallbackChildRequestId !== undefined) throw new AiCapabilityError('UNAVAILABLE');
          await tx.aiProviderRequest.update({ where: { id: linked.parentId }, data: {
            routingSnapshot: { ...parentSnapshot, fallbackChildRequestId: request.requestId } as Prisma.InputJsonValue,
          } });
        }
        const bucket = profile.routingGroup && profile.provider === 'gemini' && profile.projectId && profile.quotaBucketId
          ? parseQuotaCheckpoint(current.quotaCheckpoint).pools[geminiQuotaPoolKey(profile.projectId, profile.quotaBucketId)] : undefined;
        if (profile.routingGroup && profile.provider === 'gemini' && (!bucket || bucket.pacificDay !== geminiQuotaWindow(now.getTime()).pacificDay
          || bucket.source === 'HOLD' && capacityFailure !== 'PROVIDER_HOLD')) throw new AiCapabilityError('UNAVAILABLE');
        const operational = developmentSession()?.definition;
        const routeSnapshot = profile.routingGroup ? { version: 1, group: profile.routingGroup,
          reason: profile.routingReason, policyVersion: profile.routingPolicyVersion, profileVersion: profile.profileVersion,
          qualificationVersion: profile.qualificationVersion, bucketId: profile.quotaBucketId,
          bucketGeneration: bucket!.generation, skippedCandidates,
          ...(request.routingQualificationV1 ? { qualificationRunId: request.routingQualificationV1.runId } : {}) } : undefined;
        const completionSnapshotBase = profile.provider === 'groq' || profile.provider === 'deepseek' || profile.provider === 'vibi' ? {
          version: 1, provider: profile.provider, accountAlias: profile.accountAlias, model: profile.model,
          profileVersion: profile.profileVersion, termsVersion: profile.termsVersion,
          ...(profile.provider === 'deepseek' ? { logicalModelId: profile.logicalModelId, gatewayId: profile.gatewayId,
            protocol: 'OPENAI_CHAT_COMPLETIONS', routeVersion: profile.routeVersion } : {}),
          ...(callerService === GROQ_QUALIFICATION_CALLER ? { qualificationCampaignId: this.qualificationRuntime?.manifest.groqBenchmark?.campaignId } : {}),
          ...(vibiGrant ? { vibiQualificationGrantId: vibiGrant.definition.grantId, vibiQualificationGrantHash: serviceBodyHash(vibiGrant),
            routeVersion: profile.routeVersion } : {}),
          ...(vibiResearch ? { vibiResearchGrantHash: vibiResearch.grantHash, routeVersion: profile.routeVersion } : {}),
        } : routeSnapshot;
        const completionSnapshot = completionSnapshotBase && request.operation === 'ROADMAP_GENERATION'
          ? { ...completionSnapshotBase, operation: request.operation } : completionSnapshotBase;
        const baseSnapshot = operational?.operational
          ? { ...completionSnapshot, developmentAuthorizationId: operational.id } : completionSnapshot;
        const demoSnapshot = demo ? { ...baseSnapshot, researchDemoGrantId: demo.definition.id,
          researchDemoGrantHash: serviceBodyHash(demo.definition) } : baseSnapshot;
        const routingSnapshot = linked ? { ...demoSnapshot, fallbackRootRequestId: linked.rootRequestId, fallbackParentRowId: linked.parentId }
          : study ? { ...demoSnapshot, researchStudyGrantId: study.grant.definition.grantId,
          researchStudyGrantHash: study.grantHash, researchStudyCaseId: study.studyCase.caseId,
          researchStudyVariant: study.studyCase.variant,
          researchStudyCaptureExpiresAt: study.grant.definition.capture.expiresAt,
          researchStudyResearchRequestId: study.studyCase.researchRequestId,
          researchStudyResearchInputHash: study.studyCase.researchInputHash } : demoSnapshot;
        return tx.aiProviderRequest.create({ data: {
          callerService, requestId: request.requestId, inputHash: payloadHash, capability: request.purpose, purpose: request.purpose,
          profileVersion: profile.profileVersion, ownerResourceRef: safeResourceRef(request.resource, actorHash), policyVersion: profile.policyVersion,
          provider: profile.enabled ? profile.provider : null, projectId: profile.enabled ? profile.projectId : null,
          model: profile.enabled ? profile.model : null, deadlineAt: new Date(request.deadlineAt), status: 'ADMITTED',
          dispatchGeneration: authority.generation, createdAt: now,
          ...(routingSnapshot ? { routingSnapshot } : {}),
        } });
      });
      return { created: true, request: created };
    } catch (error) {
      if (!isUniqueViolation(error)) throw new AiCapabilityError('UNAVAILABLE');
      const prior = await this.findRequest(callerService, request.requestId);
      if (!prior) throw new AiCapabilityError('UNAVAILABLE');
      return { created: false, request: prior };
    }
  }

  private async replay(row: any, payloadHash: string): Promise<AiRequestView> {
    if (row.inputHash !== payloadHash) throw new AiCapabilityError('REQUEST_MISMATCH');
    return this.linkedResult(row);
  }

  private async linkedRequests(root: any): Promise<any[]> {
    const rows = [root];
    let current = root;
    for (let i = 0; i < 2; i += 1) {
      const childId = current.routingSnapshot?.fallbackChildRequestId;
      if (typeof childId !== 'string') break;
      const child = await this.findRequest(root.callerService, childId);
      if (!child || child.routingSnapshot?.fallbackParentRowId !== current.id
        || child.routingSnapshot.fallbackRootRequestId !== root.requestId || child.capability !== root.capability
        || child.inputHash !== root.inputHash) throw new AiCapabilityError('UNAVAILABLE');
      rows.push(child);
      current = child;
    }
    return rows;
  }

  private async linkedResult(root: any): Promise<AiRequestView> {
    const current = (await this.linkedRequests(root)).at(-1)!;
    const view = this.toView(current);
    return current.id === root.id ? view
      : { ...view, requestId: root.requestId, ...(view.harness ? { harness: { ...view.harness, requestId: root.requestId } } : {}) };
  }

  private async finishWithoutDispatch(row: any, status: 'FAILED' | 'UNKNOWN', reason: AiRequestReason, usage?: ProviderUsage): Promise<AiRequestView> {
    const result = { reason, ...(usage ? { usage } : {}) };
    await this.writeRequestResult(row.id, row.dispatchGeneration, status, result);
    const fresh = await this.prisma.aiProviderRequest.findUnique({ where: { id: row.id }, include: { attempts: true } });
    return this.toView(fresh ?? { ...row, status, result, resultExpiresAt: null });
  }

  private async dispatch(row: any, request: AiCapabilityRequest, profile: ProviderProfile, prepared: PreparedProviderRequest,
    authority: Authority, deadlineAt: number, signal?: AbortSignal,
    researchFence?: { taskId: string; workflowEpoch: number; leaseToken: number; inferenceWorkflowEpoch?: number }): Promise<AiRequestView> {
    await this.assertGovernanceEnabled(request.purpose, request.operation);
    await this.assertActorAccess(request, profile);
    if (profile.provider === 'groq' || profile.provider === 'deepseek' || profile.provider === 'vibi') {
      return this.dispatchGroq(row, request, profile, prepared, authority, deadlineAt, signal, researchFence);
    }
    if (isRecord(row.routingSnapshot) && row.routingSnapshot.researchStudyGrantHash) {
      const grant = researchStudyGrant(process.env, this.now());
      if (!grant || grant.grantHash !== row.routingSnapshot.researchStudyGrantHash
        || (prepared.kind === 'RESEARCH_SYNTH' && (!prepared.studyMeta
          || !studyCaptureAllowsSources(grant.definition.capture.sources, prepared.studyMeta.packet)
          || !studyCaptureAllowsSnapshots(grant.definition.capture.snapshots, prepared.studyMeta.packet)))
        || !(await checkResearchStudyCaptureSink())) {
        return this.finishWithoutDispatch(row, 'FAILED', 'POLICY_DENIED');
      }
    }
    const providerDeadlineAt = deadlineAt - PROVIDER_SETTLEMENT_RESERVE_MS;
    if (providerDeadlineAt <= this.now()) return this.finishWithoutDispatch(row, 'FAILED', 'EXPIRED');
    const hydrogenLane = profile.pricing.version === 'gemini-hydrogen-free-v1';
    const countDeadlineAt = hydrogenLane ? Math.min(providerDeadlineAt, this.now() + 5_000) : providerDeadlineAt;
    try { this.qualificationBudget?.reserve(request, 'COUNT_TOKENS', undefined, this.now()); }
    catch (error) {
      if (error instanceof QualificationCallLimitError) return this.finishWithoutDispatch(row, 'FAILED', 'QUOTA_EXCEEDED');
      throw error;
    }
    let countAttempt: any;
    let countAdmission: Awaited<ReturnType<typeof this.admit>>;
    try {
      countAttempt = await this.createAttempt(row, profile, authority, 'COUNT_TOKENS', new Date(countDeadlineAt));
      countAdmission = await this.admit(countAttempt, row, profile, 0, countDeadlineAt, signal);
    } catch (error) {
      this.qualificationBudget?.release(request, 'COUNT_TOKENS');
      throw error;
    }
    if (!countAdmission.ok) {
      this.qualificationBudget?.release(request, 'COUNT_TOKENS');
      return this.finishWithoutDispatch(row, 'FAILED', countAdmission.reason);
    }
    let countedTokens: number;
    let countResponseReceived = false;
    let countDispatchStarted = false;
    let countStartedAt = this.now();
    try {
      countedTokens = await this.transport.countTokens(profile, prepared.countTokensBody, countDeadlineAt, signal,
        async () => {
          this.qualificationBudget?.assertReserved(request, 'COUNT_TOKENS');
          await this.markDispatched(row, countAttempt, authority.generation, researchFence,
            request, prepared.maxOutputTokens, undefined, prepared.inputEstimateTokens, profile);
          countDispatchStarted = true;
          countStartedAt = this.now();
        });
      countResponseReceived = true;
      this.qualificationBudget?.settle(request, 'COUNT_TOKENS', { inputTokens: 0, outputTokens: 0, usdMicros: 0 });
      await this.updateAttempt(row, countAttempt, authority.generation, 'SETTLED',
        { outcome: 'COUNTED', observedInputTokens: countedTokens, observedUsdMicros: 0n, settledAt: new Date(this.now()) }, true);
    } catch (error) {
      const failedBeforeDispatch = !countDispatchStarted;
      if (failedBeforeDispatch) this.qualificationBudget?.release(request, 'COUNT_TOKENS');
      if (error instanceof QualificationCallLimitError) {
        await this.updateAttempt(row, countAttempt, authority.generation, 'NOT_SENT', { outcome: 'QUALIFICATION_CALL_LIMIT' }, false);
        return this.finishWithoutDispatch(row, 'FAILED', 'QUOTA_EXCEEDED');
      }
      const receivedProviderFailure = error instanceof GeminiProviderError && error.providerStatus !== undefined
        && error.dispatchCertainty !== 'UNKNOWN';
      const recorded = await this.recordUnknown(row, countAttempt, authority.generation, error, 'COUNT_TOKENS', request.requestId,
        request.provenance.traceId, providerDeadlineAt, this.now() - countStartedAt, countResponseReceived, failedBeforeDispatch);
      if (failedBeforeDispatch && !recorded) return this.finishWithoutDispatch(row, 'UNKNOWN', 'UNKNOWN_OUTCOME');
      await this.createAttempt(row, profile, authority, 'GENERATE', new Date(providerDeadlineAt), {
        outcome: failedBeforeDispatch ? 'COUNT_TOKENS_NOT_SENT'
          : receivedProviderFailure ? 'COUNT_TOKENS_REJECTED' : 'COUNT_TOKENS_UNKNOWN',
      });
      const countStatus = failedBeforeDispatch ? 'FAILED' : receivedProviderFailure ? 'FAILED' : 'UNKNOWN';
      const countReason = failedBeforeDispatch ? 'UNAVAILABLE' : errorReason(error);
      await this.maybeRecordStudyCapture(row, request, profile, prepared, {
        attemptId: countAttempt.attemptId, providerPhase: 'COUNT_TOKENS', status: countStatus, terminalReason: countReason,
      }, researchFence);
      if (failedBeforeDispatch) return this.finishWithoutDispatch(row, 'FAILED', 'UNAVAILABLE');
      return this.finishWithoutDispatch(row, receivedProviderFailure ? 'FAILED' : 'UNKNOWN', errorReason(error));
    }

    const maxDecisionInputTokens = this.qualificationRuntime?.manifest.maxDecisionInputTokens
      ?? this.qualificationBudget?.limits.maxDecisionInputTokens;
    if (countedTokens > profile.maxInputTokens || countedTokens > (profile.limits?.tpm ?? 0)
      || (maxDecisionInputTokens !== undefined && countedTokens > maxDecisionInputTokens)) {
      const generateAttempt = await this.createAttempt(row, profile, authority, 'GENERATE', new Date(providerDeadlineAt), { outcome: 'INPUT_TOKENS_EXCEEDED' });
      return this.finishWithoutDispatch(row, 'FAILED', 'POLICY_DENIED');
    }
    const effectiveInputCap = Math.min(
      profile.maxInputTokens,
      profile.limits?.tpm ?? 0,
      maxDecisionInputTokens ?? Number.MAX_SAFE_INTEGER,
    );
    const reservedInputTokens = Math.min(
      effectiveInputCap,
      countedTokens + geminiStructuredInputHeadroom(profile, prepared),
    );
    const reservedUsdMicros = reserveMicros(profile, reservedInputTokens, prepared.maxOutputTokens);
    try { this.qualificationBudget?.reserve(request, 'GENERATE', { inputTokens: reservedInputTokens,
      outputTokens: prepared.maxOutputTokens, usdMicros: Number(reservedUsdMicros) }, this.now()); }
    catch (error) {
      if (error instanceof QualificationCallLimitError) return this.finishWithoutDispatch(row, 'FAILED', 'QUOTA_EXCEEDED');
      throw error;
    }
    let generateAttempt: any;
    try {
      generateAttempt = await this.createAttempt(row, profile, authority, 'GENERATE', new Date(providerDeadlineAt), {
        reservedInputTokens, reservedOutputTokens: prepared.maxOutputTokens,
      });
    } catch (error) {
      this.qualificationBudget?.release(request, 'GENERATE');
      throw error;
    }
    let budget: BudgetReservation;
    try {
      budget = await this.reserveBudget(row, generateAttempt, profile, request, authority.generation, reservedInputTokens, prepared.maxOutputTokens);
    } catch (error) {
      this.qualificationBudget?.release(request, 'GENERATE');
      if (error instanceof BudgetLimitError) {
        await this.updateAttempt(row, generateAttempt, authority.generation, 'NOT_SENT', { outcome: 'BUDGET_DENIED' }, false);
        return this.finishWithoutDispatch(row, 'FAILED', 'QUOTA_EXCEEDED');
      }
      await this.updateAttempt(row, generateAttempt, authority.generation, 'NOT_SENT', { outcome: 'BUDGET_UNAVAILABLE' }, false);
      return this.finishWithoutDispatch(row, 'FAILED', 'UNAVAILABLE');
    }
    let generationAdmission: Awaited<ReturnType<typeof this.admit>>;
    try { generationAdmission = await this.admit(generateAttempt, row, profile, reservedInputTokens, providerDeadlineAt, signal); }
    catch (error) {
      this.qualificationBudget?.release(request, 'GENERATE');
      await this.releaseBudget(row, generateAttempt, authority.generation, budget);
      await this.updateAttempt(row, generateAttempt, authority.generation, 'NOT_SENT', { outcome: 'ADMISSION_FAILED' }, false);
      throw error;
    }
    if (!generationAdmission.ok) {
      this.qualificationBudget?.release(request, 'GENERATE');
      await this.releaseBudget(row, generateAttempt, authority.generation, budget);
      await this.updateAttempt(row, generateAttempt, authority.generation, generationAdmission.quotaUnknown ? 'RESERVED' : 'NOT_SENT', {
        reservedUsdMicros: 0n, ...(!generationAdmission.quotaUnknown ? { reservationId: null, quotaPool: null,
          quotaMinuteWindow: null, quotaPacificDay: null } : {}), outcome: generationAdmission.quotaUnknown ? 'QUOTA_ADMISSION_UNKNOWN' : generationAdmission.reason,
      }, false);
      return this.finishWithoutDispatch(row, 'FAILED', generationAdmission.reason === 'QUOTA_EXCEEDED' ? 'QUOTA_EXCEEDED' : 'UNAVAILABLE');
    }

    let generated: { body: unknown; responseHash: string } | undefined;
    let extracted: ExtractedProviderResult;
    let generationStartedAt = this.now();
    let generationResponseReceived = false;
    let generationDispatchStarted = false;
    try {
      generated = await this.transport.generate(profile, prepared.generationBody, providerDeadlineAt, signal,
        async () => {
          this.qualificationBudget?.assertReserved(request, 'GENERATE');
          await this.markDispatched(row, generateAttempt, authority.generation, researchFence,
            request, prepared.maxOutputTokens, undefined, reservedInputTokens, profile);
          generationDispatchStarted = true;
          generationStartedAt = this.now();
        });
      generationResponseReceived = true;
      extracted = this.registry.extract(request, profile, prepared, generated.body);
      const encoded = JSON.stringify(extracted.result);
      if (!encoded || Buffer.byteLength(encoded, 'utf8') > AI_REQUEST_MAX_BYTES) throw new AiProviderInputError();
      const actual = extracted.actualUsdMicros ?? actualMicros(profile, extracted.usage);
      const overDemoOrStudyTokens = isRecord(row.routingSnapshot)
        && (row.routingSnapshot.researchDemoGrantHash || row.routingSnapshot.researchStudyGrantHash)
        && (extracted.usage.inputTokens > reservedInputTokens || extracted.usage.outputTokens > prepared.maxOutputTokens);
      if (actual > budget.amount || overDemoOrStudyTokens) {
        const safeTrace = safeTraceId(request.provenance.traceId);
        const elapsed = Math.min(3_600_000, Math.max(0, Math.floor(this.now() - generationStartedAt)));
        const remaining = Math.min(3_600_000, Math.max(0, Math.floor(providerDeadlineAt - this.now())));
        await this.updateAttempt(row, generateAttempt, authority.generation, 'UNKNOWN', {
          outcome: `OVER_RESERVATION|ORIGIN=LOCAL_RUNTIME|HOP=AI_CAPABILITY_SERVICE|HTTP=NONE|NETWORK=NONE|ABORT=NONE`
            + `|ELAPSED_MS=${elapsed}|REMAINING_MS=${remaining}|REQUEST_ID=${request.requestId}|ATTEMPT_ID=${generateAttempt.attemptId}`
            + `${safeTrace ? `|TRACE_ID=${safeTrace}` : ''}|CERTAINTY=SENT`,
          observedInputTokens: extracted.usage.inputTokens, observedOutputTokens: extracted.usage.outputTokens,
          observedUsdMicros: actual, responseHash: generated.responseHash, settledAt: new Date(this.now()),
        }, false);
        this.qualificationBudget?.settle(request, 'GENERATE', { inputTokens: extracted.usage.inputTokens,
          outputTokens: extracted.usage.outputTokens, usdMicros: Number(actual) });
        await this.maybeRecordStudyCapture(row, request, profile, prepared, {
          attemptId: generateAttempt.attemptId, providerPhase: 'GENERATE', countAttemptId: countAttempt.attemptId,
          status: 'UNKNOWN', terminalReason: 'OVER_RESERVATION', responseHash: generated.responseHash, providerUsage: extracted.usage,
        }, researchFence);
        return this.finishWithoutDispatch(row, 'UNKNOWN', 'UNKNOWN_OUTCOME');
      }
      await this.settleBudget(row, generateAttempt, authority.generation, budget, actual, extracted, generated.responseHash);
      this.qualificationBudget?.settle(request, 'GENERATE', { inputTokens: extracted.usage.inputTokens,
        outputTokens: extracted.usage.outputTokens, usdMicros: Number(actual) });
      const expiresAt = new Date(this.now() + RESULT_TTL_MS);
      try {
        await this.writeRequestResult(row.id, authority.generation, 'SETTLED', {
          payload: extracted.result,
          usage: {
            ...extracted.usage,
            ...(extracted.tokenDetails?.cachedTokens !== undefined ? { cachedTokens: extracted.tokenDetails.cachedTokens } : {}),
            ...(extracted.tokenDetails?.reasoningTokens !== undefined ? { reasoningTokens: extracted.tokenDetails.reasoningTokens } : {}),
          },
        }, expiresAt);
      } catch {
        return this.finishWithoutDispatch(row, 'UNKNOWN', 'UNKNOWN_OUTCOME');
      }
      if (profile.provider === 'gemini' && profile.model) {
        await this.quota.clearModelDegradedHint?.(profile.model as GeminiModel).catch(() => undefined);
      }
      await this.maybeRecordStudyCapture(row, request, profile, prepared, {
        attemptId: generateAttempt.attemptId, providerPhase: 'GENERATE', countAttemptId: countAttempt.attemptId,
        status: 'SETTLED', responseHash: generated.responseHash, extracted,
      }, researchFence);
      const fresh = await this.findRequest(row.callerService, row.requestId);
      return this.toView(fresh ?? { ...row, status: 'UNKNOWN', result: { reason: 'UNKNOWN_OUTCOME' }, attempts: [] });
    } catch (error) {
      const failedBeforeDispatch = !generationDispatchStarted;
      if (failedBeforeDispatch) this.qualificationBudget?.release(request, 'GENERATE');
      if (error instanceof QualificationCallLimitError) {
        await this.updateAttempt(row, generateAttempt, authority.generation, 'NOT_SENT', { outcome: 'QUALIFICATION_CALL_LIMIT' }, false);
        await this.releaseBudget(row, generateAttempt, authority.generation, budget);
        return this.finishWithoutDispatch(row, 'FAILED', 'QUOTA_EXCEEDED');
      }
      let providerUsage: ProviderUsage | undefined;
      if (!failedBeforeDispatch && generated && isRecord(row.routingSnapshot) && row.routingSnapshot.researchStudyGrantHash) {
        try {
          const usage = readGeminiUsage(generated.body);
          if (usage.inputTokens <= 2_147_483_647 && usage.outputTokens <= 2_147_483_647) providerUsage = usage;
        } catch { /* The durable reservation remains charged when usage is absent or malformed. */ }
      }
      const recorded = await this.recordUnknown(row, generateAttempt, authority.generation, error, 'GENERATE', request.requestId,
        request.provenance.traceId, providerDeadlineAt, this.now() - generationStartedAt, generationResponseReceived, failedBeforeDispatch,
        providerUsage && generated ? { usage: providerUsage, responseHash: generated.responseHash } : undefined);
      if (failedBeforeDispatch) {
        if (!recorded) return this.finishWithoutDispatch(row, 'UNKNOWN', 'UNKNOWN_OUTCOME');
        await this.releaseBudget(row, generateAttempt, authority.generation, budget);
        await this.maybeRecordStudyCapture(row, request, profile, prepared, {
          attemptId: generateAttempt.attemptId, providerPhase: 'GENERATE', countAttemptId: countAttempt.attemptId,
          status: 'FAILED', terminalReason: 'UNAVAILABLE',
        }, researchFence);
        return this.finishWithoutDispatch(row, 'FAILED', 'UNAVAILABLE');
      }
      const rejected = error instanceof GeminiProviderError && error.providerStatus !== undefined && error.dispatchCertainty !== 'UNKNOWN'
        && error.providerStatus >= 400 && error.providerStatus < 500 && ![408, 499].includes(error.providerStatus);
      await this.maybeRecordStudyCapture(row, request, profile, prepared, {
        attemptId: generateAttempt.attemptId, providerPhase: 'GENERATE', countAttemptId: countAttempt.attemptId,
        status: rejected ? 'FAILED' : 'UNKNOWN', terminalReason: errorReason(error), responseHash: generated?.responseHash, providerUsage,
      }, researchFence);
      return this.finishWithoutDispatch(row, rejected ? 'FAILED' : 'UNKNOWN', errorReason(error));
    }
  }

  private async dispatchGroq(row: any, request: AiCapabilityRequest, profile: ProviderProfile, prepared: PreparedProviderRequest,
    authority: Authority, deadlineAt: number, signal?: AbortSignal,
    researchFence?: { taskId: string; workflowEpoch: number; leaseToken: number; inferenceWorkflowEpoch?: number }): Promise<AiRequestView> {
    const providerDeadlineAt = deadlineAt - PROVIDER_SETTLEMENT_RESERVE_MS;
    const vibi = profile.provider === 'vibi';
    const deepseekServing = profile.provider === 'deepseek' && profile.eligibilityState === 'ENABLED';
    const providerLabel = vibi ? 'VIBI' : deepseekServing ? 'DEEPSEEK' : 'GROQ';
    const vibiServing = (vibi || deepseekServing) && profile.eligibilityState === 'ENABLED';
    const inputEstimate = vibi && !vibiServing ? profile.maxInputTokens : prepared.inputEstimateTokens;
    const maxDecisionInput = this.qualificationRuntime?.manifest.maxDecisionInputTokens ?? this.qualificationBudget?.limits.maxDecisionInputTokens;
    if (!inputEstimate || inputEstimate > profile.maxInputTokens || inputEstimate > (maxDecisionInput ?? Number.MAX_SAFE_INTEGER)
      || prepared.maxOutputTokens > profile.maxOutputTokens || providerDeadlineAt <= this.now()) {
      return this.finishWithoutDispatch(row, 'FAILED', providerDeadlineAt <= this.now() ? 'EXPIRED' : 'POLICY_DENIED');
    }
    const qualificationBudget = vibi ? undefined : this.qualificationBudget;
    const qualifyingDeepSeek = deepseekServing && this.qualificationRuntime?.manifest.qualificationProvider === 'DEEPSEEK';
    const meteredProvider = qualifyingDeepSeek ? 'deepseek' : 'groq';
    const reservedInputTokens = qualifyingDeepSeek ? Math.min(maxDecisionInput ?? profile.maxInputTokens, profile.maxInputTokens) : inputEstimate;
    const exceedsTokenReservation = (usage: ProviderUsage) =>
      usage.inputTokens > (vibiServing && !qualifyingDeepSeek ? profile.maxInputTokens : reservedInputTokens)
      || (vibi || qualifyingDeepSeek) && usage.outputTokens > prepared.maxOutputTokens;
    const qualificationCost = qualifyingDeepSeek
      ? Number(reserveMicros(profile, reservedInputTokens, prepared.maxOutputTokens)) : 0;
    try { qualificationBudget?.reserve(request, 'GENERATE', { inputTokens: reservedInputTokens,
      outputTokens: prepared.maxOutputTokens, usdMicros: qualificationCost }, this.now(), meteredProvider); }
    catch (error) {
      if (error instanceof QualificationCallLimitError) return this.finishWithoutDispatch(row, 'FAILED', 'QUOTA_EXCEEDED');
      throw error;
    }
    let attempt: any;
    try { attempt = await this.createAttempt(row, profile, authority, 'GENERATE', new Date(providerDeadlineAt), {
      reservedInputTokens, reservedOutputTokens: prepared.maxOutputTokens,
    }); } catch (error) {
      qualificationBudget?.release(request, 'GENERATE', meteredProvider);
      throw error;
    }
    let budget: BudgetReservation;
    try { budget = await this.reserveBudget(row, attempt, profile, request, authority.generation, reservedInputTokens, prepared.maxOutputTokens); }
    catch (error) {
      qualificationBudget?.release(request, 'GENERATE', meteredProvider);
      await this.updateAttempt(row, attempt, authority.generation, 'NOT_SENT', { outcome: 'BUDGET_UNAVAILABLE' }, false);
      return this.finishWithoutDispatch(row, 'FAILED', error instanceof BudgetLimitError ? 'QUOTA_EXCEEDED' : 'UNAVAILABLE');
    }
    const accountPool = this.groqAccountPool(profile);
    const minuteWindow = Math.floor(this.now() / 60_000);
    try {
      await this.updateAttempt(row, attempt, authority.generation, 'RESERVED', { reservationId: attempt.attemptId,
        quotaPool: accountPool, quotaMinuteWindow: BigInt(minuteWindow), outcome: null }, false);
    } catch {
      qualificationBudget?.release(request, 'GENERATE', meteredProvider);
      await this.releaseBudget(row, attempt, authority.generation, budget);
      return this.finishWithoutDispatch(row, 'UNKNOWN', 'UNKNOWN_OUTCOME');
    }
    let generated: { body: unknown; responseHash: string; rateLimit?: string } | undefined;
    let started = false;
    let responseReceived = false;
    let costAnomalySeen = false;
    try {
      generated = await this.groqTransport.generate(profile, prepared.generationBody, providerDeadlineAt, signal, async () => {
        qualificationBudget?.assertReserved(request, 'GENERATE', meteredProvider);
        if (profile.provider === 'groq' && ['companion-text', 'operator-decision'].includes(request.purpose)) {
          await this.waitForGroqReadCapacity(profile, accountPool, reservedInputTokens + prepared.maxOutputTokens, providerDeadlineAt, signal);
        }
        await this.markDispatched(row, attempt, authority.generation, researchFence,
          request, prepared.maxOutputTokens, { profile, pool: accountPool, reservedTokens: reservedInputTokens + prepared.maxOutputTokens },
          prepared.inputEstimateTokens, profile);
        started = true;
      });
      responseReceived = true;
      const extracted = this.groqAdapter.extract(request, profile, prepared, generated.body);
      const costStatus = extracted.reportedCostStatus ?? (extracted.actualUsdMicros === undefined ? 'MISSING' : 'REPORTED');
      const cost = completionCost(profile, extracted.usage, budget.amount, extracted);
      const actual = cost.actual;
      const overEstimate = exceedsTokenReservation(extracted.usage);
      const costAnomaly = vibiServing && !qualifyingDeepSeek ? costStatus === 'MALFORMED' : cost.anomaly || qualifyingDeepSeek && overEstimate;
      costAnomalySeen = costAnomaly;
      if (costAnomaly) qualificationBudget?.markFreeProviderCostAnomaly();
      await this.settleBudget(row, attempt, authority.generation, budget, actual,
        { ...extracted, reportedCostStatus: costStatus }, generated.responseHash, generated.rateLimit,
        (qualifyingDeepSeek || vibi && !vibiServing) && cost.overrun || (vibi || qualifyingDeepSeek) && overEstimate);
      qualificationBudget?.settle(request, 'GENERATE', { ...extracted.usage, usdMicros: Number(actual) }, meteredProvider);
      if (costAnomaly) return this.finishWithoutDispatch(row, 'FAILED', 'POLICY_DENIED');
      if (overEstimate) return this.finishWithoutDispatch(row, 'UNKNOWN', 'UNKNOWN_OUTCOME');
      const expiresAt = new Date(this.now() + RESULT_TTL_MS);
      await this.writeRequestResult(row.id, authority.generation, 'SETTLED', {
        payload: extracted.result,
        usage: {
          ...extracted.usage,
          ...(extracted.tokenDetails?.cachedTokens !== undefined ? { cachedTokens: extracted.tokenDetails.cachedTokens } : {}),
          ...(extracted.tokenDetails?.reasoningTokens !== undefined ? { reasoningTokens: extracted.tokenDetails.reasoningTokens } : {}),
        },
      }, expiresAt);
      const fresh = await this.findRequest(row.callerService, row.requestId);
      return this.toView(fresh ?? { ...row, status: 'UNKNOWN', result: { reason: 'UNKNOWN_OUTCOME' }, attempts: [] });
    } catch (error) {
      const providerError = error instanceof GroqProviderError ? error : undefined;
      const knownUsage = providerError?.usage;
      if (started && generated && responseReceived && providerError && knownUsage) {
        if (providerError.malformedDetail) {
          console.warn('[AiCapabilityService] Malformed completion response', {
            requestId: row.requestId, detail: providerError.malformedDetail,
          });
        }
        const costStatus = providerError.reportedCostStatus;
        const tokenDetails = providerError.tokenDetails;
        const cost = completionCost(profile, knownUsage, budget.amount, { ...providerError, tokenDetails });
        const actual = cost.actual;
        const overEstimate = exceedsTokenReservation(knownUsage);
        const costAnomaly = vibiServing && !qualifyingDeepSeek ? costStatus === 'MALFORMED' : cost.anomaly || qualifyingDeepSeek && overEstimate;
        if (costAnomaly) qualificationBudget?.markFreeProviderCostAnomaly();
        const extracted = { result: {}, usage: knownUsage, responseHash: generated.responseHash,
          actualUsdMicros: actual, reportedCostStatus: costStatus, tokenDetails, providerRequestId: providerError.providerRequestId };
        await this.settleBudget(row, attempt, authority.generation, budget, actual, extracted, generated.responseHash, generated.rateLimit,
          (qualifyingDeepSeek || vibi && !vibiServing) && cost.overrun || (vibi || qualifyingDeepSeek) && overEstimate);
        qualificationBudget?.settle(request, 'GENERATE', { ...knownUsage, usdMicros: Number(actual) }, meteredProvider);
        return this.finishWithoutDispatch(row, 'FAILED', costAnomaly ? 'POLICY_DENIED' : errorReason(error), knownUsage);
      }
      const sentWithoutAuthoritativeUsage = started && providerError !== undefined && providerError.dispatchCertainty !== 'NOT_SENT'
        && providerError.category !== 'RESPONSE_TOO_LARGE'
        && (providerError.providerStatus !== undefined || responseReceived && providerError.category === 'MALFORMED_RESPONSE');
      if (sentWithoutAuthoritativeUsage) {
        if (providerError.malformedDetail) {
          console.warn('[AiCapabilityService] Malformed completion response', {
            requestId: row.requestId, detail: providerError.malformedDetail,
          });
        }
        const actual = providerError.actualUsdMicros ?? 0n;
        const costAnomaly = providerError.reportedCostStatus === 'MALFORMED' || budget.amount > 0n && actual > budget.amount;
        if (costAnomaly) qualificationBudget?.markFreeProviderCostAnomaly();
        await this.holdGroqUsageUnknown(row, attempt, authority.generation, budget, providerError, generated?.responseHash);
        return this.finishWithoutDispatch(row, 'UNKNOWN', costAnomaly ? 'POLICY_DENIED' : errorReason(error));
      }
      const failedBeforeDispatch = !started || error instanceof GroqProviderError && error.dispatchCertainty === 'NOT_SENT';
      if (failedBeforeDispatch) {
        qualificationBudget?.release(request, 'GENERATE', meteredProvider);
        await this.releaseBudget(row, attempt, authority.generation, budget);
        const localCode = isRecord(error) && typeof error.code === 'string'
          && ['P1001','P1002','P1008','P1017','P2024','P2028','P2034'].includes(error.code) ? error.code : 'UNCLASSIFIED';
        await this.updateAttempt(row, attempt, authority.generation, 'NOT_SENT', { reservationId: null, reservedUsdMicros: 0n,
          outcome: error instanceof GroqProviderError
            ? error.malformedDetail === 'TPM_REQUEST_TOO_LARGE'
              ? `${providerLabel}_${error.category}_NOT_SENT|TPM_REQUEST_TOO_LARGE`
              : `${providerLabel}_${error.category}_NOT_SENT`
            : `${providerLabel}_LOCAL_FAILURE|LOCAL_CODE=${localCode}`, settledAt: new Date(this.now()) }, false);
        const reason = error instanceof BudgetLimitError ? 'QUOTA_EXCEEDED' : errorReason(error);
        return this.finishWithoutDispatch(row, 'FAILED', reason === 'UNKNOWN_OUTCOME' ? 'UNAVAILABLE' : reason);
      }
      const certainty = error instanceof GroqProviderError ? error.dispatchCertainty : 'UNKNOWN';
      await this.updateAttempt(row, attempt, authority.generation, 'UNKNOWN', {
        outcome: `GENERATE_${providerLabel}_${error instanceof GroqProviderError ? error.category : 'UNKNOWN'}_HTTP_${error instanceof GroqProviderError ? error.providerStatus ?? 'NONE' : 'NONE'}`
          + `|ORIGIN=${error instanceof GroqProviderError ? error.errorOrigin : 'UNKNOWN'}|CERTAINTY=${certainty}`
          + (costAnomalySeen ? '|COST_ANOMALY=UNRECONCILED' : ''),
        ...(error instanceof GroqProviderError && error.providerRequestId ? { providerRequestId: error.providerRequestId } : {}),
      }, false);
      return this.finishWithoutDispatch(row, 'UNKNOWN', errorReason(error));
    }
  }

  private async createAttempt(row: any, profile: ProviderProfile, authority: Authority, phase: AttemptPhase, deadlineAt: Date,
    extra: Record<string, unknown> = {}): Promise<any> {
    const attemptNumber = await this.prisma.aiProviderAttempt.count({ where: { requestRowId: row.id } }) + 1;
    return this.prisma.aiProviderAttempt.create({ data: { requestRowId: row.id, attemptNumber, attemptId: randomUUID(), phase,
      dispatchState: 'NOT_SENT', reservationId: null, quotaPool: null, policyVersion: profile.policyVersion,
      reservedInputTokens: null, observedInputTokens: null, reservedOutputTokens: null, observedOutputTokens: null,
      reservedUsdMicros: 0n, observedUsdMicros: null, deadlineAt, ...extra } });
  }

  private async waitForQuotaDependencyRetry(deadlineAt: number, signal?: AbortSignal,
    delayMs = 250 + Math.floor(Math.random() * 501)): Promise<boolean> {
    if (signal?.aborted || deadlineAt - this.now() <= delayMs) return false;
    return new Promise<boolean>((resolve) => {
      const finish = (elapsed: boolean) => {
        clearTimeout(timer);
        signal?.removeEventListener('abort', onAbort);
        resolve(elapsed && !signal?.aborted && deadlineAt > this.now());
      };
      const onAbort = () => finish(false);
      const timer = setTimeout(() => finish(true), delayMs);
      signal?.addEventListener('abort', onAbort, { once: true });
    });
  }

  private async admit(attempt: any, row: any, profile: ProviderProfile, reservedTokens: number, deadlineAt: number, signal?: AbortSignal): Promise<
    { ok: true } | { ok: false; reason: AiRequestReason; quotaUnknown?: boolean }> {
    if (profile.pricing.version === 'gemini-hydrogen-free-v1' && attempt.phase === 'COUNT_TOKENS') {
      if (signal?.aborted || deadlineAt <= this.now()) return { ok: false, reason: 'EXPIRED' };
      if (!await this.quota.isAvailable()) return { ok: false, reason: 'UNAVAILABLE' };
      // Google excludes countTokens from inference quota. The physical call is still journaled and fenced.
      await this.updateAttempt(row, attempt, row.dispatchGeneration, 'RESERVED', { reservationId: attempt.attemptId }, false);
      return { ok: true };
    }
    let dependencyRetries = 0;
    const pool = geminiQuotaPoolKey(profile.projectId!, profile.quotaBucketId ?? profile.model!);
    while (true) {
      if (deadlineAt <= this.now()) {
        await this.updateAttempt(row, attempt, row.dispatchGeneration, 'NOT_SENT', { outcome: 'DEADLINE_EXCEEDED' }, false);
        return { ok: false, reason: 'EXPIRED' };
      }
      const nowMs = this.now();
      const window = geminiQuotaWindow(nowMs);
      await this.updateAttempt(row, attempt, row.dispatchGeneration, 'NOT_SENT', { quotaPool: pool,
        quotaMinuteWindow: BigInt(window.minuteWindow), quotaPacificDay: window.pacificDay, outcome: 'QUOTA_PENDING' }, false);
      try {
        const result = await this.quota.reserveCall({ attemptId: attempt.attemptId, projectId: profile.projectId!, model: profile.model as never,
          quotaBucketId: profile.quotaBucketId,
          limits: profile.limits!, reservedTokens, nowMs, recover: () => this.recoverQuota(pool, window) });
        if (!result.reserved) {
          const operational = developmentSession()?.definition.operational;
          const outcome = operational ? `GEMINI_PRE_DISPATCH_${result.reason === 'COOLDOWN' ? 'PROVIDER_HOLD' : 'DAILY_QUOTA_EXCEEDED'}`
            : result.reason;
          await this.updateAttempt(row, attempt, row.dispatchGeneration, 'NOT_SENT', { reservationId: null, quotaPool: null,
            quotaMinuteWindow: null, quotaPacificDay: null, outcome }, false);
          return { ok: false, reason: result.reason === 'RPD_EXCEEDED' || result.reason === 'RPM_EXCEEDED'
            || result.reason === 'TPM_EXCEEDED' || result.reason === 'COOLDOWN' ? 'QUOTA_EXCEEDED' : 'UNAVAILABLE' };
        }
        await this.updateAttempt(row, attempt, row.dispatchGeneration, 'RESERVED', { reservationId: attempt.attemptId, outcome: null }, false);
        return { ok: true };
      } catch (error) {
        if (error instanceof GeminiQuotaStoreUnavailableError && dependencyRetries === 0
          && await this.waitForQuotaDependencyRetry(deadlineAt, signal)) {
          dependencyRetries += 1;
          continue;
        }
        await this.updateAttempt(row, attempt, row.dispatchGeneration, 'RESERVED', { reservationId: attempt.attemptId,
          outcome: error instanceof GeminiQuotaStoreUnavailableError
            ? 'QUOTA_RECOVERY_OR_STORE_UNKNOWN' : 'QUOTA_ADMISSION_UNKNOWN', settledAt: new Date(this.now()) }, false);
        return { ok: false, reason: 'UNAVAILABLE', quotaUnknown: true };
      }
    }
  }

  private orderTierFirstCandidates(candidates: ProviderProfile[], startIndex = 0): ProviderProfile[] {
    if (candidates.length <= 1) return candidates;
    const tiers: ProviderProfile[][] = [];
    const tierByModel = new Map<string, number>();
    for (const profile of candidates) {
      const key = profile.model ?? '';
      let tierIdx = tierByModel.get(key);
      if (tierIdx === undefined) {
        tierIdx = tiers.length;
        tierByModel.set(key, tierIdx);
        tiers.push([]);
      }
      tiers[tierIdx]!.push(profile);
    }
    const ordered: ProviderProfile[] = [];
    for (const tier of tiers) {
      const tierStart = startIndex % tier.length;
      for (let offset = 0; offset < tier.length; offset += 1) {
        ordered.push(tier[(tierStart + offset) % tier.length]!);
      }
    }
    return ordered;
  }

  private async isLinkedFailoverEligible(rowId: string, lastResult: AiRequestView,
    sourceProvider: string | null, targetProvider: string): Promise<boolean> {
    if (lastResult.status !== 'FAILED') return false;
    const attempts = await this.prisma.aiProviderAttempt.findMany({
      where: { requestRowId: rowId },
      orderBy: { attemptNumber: 'desc' },
      select: { attemptNumber: true, phase: true, dispatchState: true, outcome: true },
    });
    const ordered = [...attempts].sort((a, b) => b.attemptNumber - a.attemptNumber);
    const latest = ordered[0]?.outcome === 'COUNT_TOKENS_REJECTED' || ordered[0]?.outcome === 'COUNT_TOKENS_UNKNOWN'
      ? ordered[1] : ordered[0];
    if (!latest || typeof latest.outcome !== 'string') return false;
    if (latest.dispatchState === 'NOT_SENT') {
      return /^(?:GEMINI_PRE_DISPATCH_(?:PROVIDER_HOLD|DAILY_QUOTA_EXCEEDED)|RPD_EXCEEDED|RPM_EXCEEDED|TPM_EXCEEDED|COOLDOWN)$/u.test(latest.outcome)
        || /^GENERATE_(?:GROQ|DEEPSEEK|VIBI)_[A-Z_]+_HTTP_(?:NONE|\d{3}).*\|CERTAINTY=NOT_SENT(?:\||$)/u.test(latest.outcome);
    }
    // A received, definitive Gemini project rejection can rotate within Gemini. This
    // exception never authorizes a provider switch or retries an unknown outcome.
    if (sourceProvider === 'gemini' && targetProvider === 'gemini'
      && (latest.dispatchState === 'SETTLED'
        || (latest.dispatchState === 'UNKNOWN' && /\|ORIGIN=GEMINI\|.*\|CERTAINTY=SENT(?:\||$)/u.test(latest.outcome)))) {
      return /RATE_LIMIT_EXCEEDED.*(?:HTTP=429|_429)|AUTH_FAILED.*(?:HTTP=401|HTTP=403|_401|_403)/u.test(latest.outcome);
    }
    return false;
  }

  private async tryLinkedFailover(
    row: any,
    request: AiCapabilityRequest,
    initialResult: AiRequestView,
    failoverCandidates: ProviderProfile[],
    authority: Authority,
    deadlineAt: number,
    signal?: AbortSignal,
    researchFence?: { taskId: string; workflowEpoch: number; leaseToken: number; inferenceWorkflowEpoch?: number },
  ): Promise<AiRequestView> {
    let currentResult = initialResult;
    let parent = row;
    for (const candidate of failoverCandidates.slice(0, 2)) {
      if (signal?.aborted || this.now() + 3_000 >= deadlineAt) break;
      if (!await this.isLinkedFailoverEligible(parent.id, currentResult, parent.provider ?? null, candidate.provider)) continue;
      const capacity = await this.capacityAvailability(candidate, authority);
      if (capacity === 'COMMON_UNAVAILABLE' || capacity === 'GLOBAL_SPEND_SAFETY') break;
      if (capacity !== 'AVAILABLE') continue;
      const requestId = capabilityRequestId(`nexedu.provider-fallback.v1\0${row.requestId}\0${candidate.provider}\0${candidate.projectId}\0${candidate.model}`);
      const alternate = { ...request, requestId };
      let nextPrepared: PreparedProviderRequest;
      try {
        nextPrepared = candidate.provider === 'groq' || candidate.provider === 'deepseek' || candidate.provider === 'vibi'
          ? this.groqAdapter.prepare(alternate, candidate)
          : this.registry.prepare(alternate, candidate);
      } catch {
        continue;
      }
      const actorHash = typeof row.ownerResourceRef === 'string' ? /:actor-([a-f0-9]{64})$/u.exec(row.ownerResourceRef)?.[1] : undefined;
      const created = await this.createRequest(row.callerService, alternate, row.inputHash, candidate, authority,
        new Date(this.now()), actorHash, [], undefined, undefined, undefined,
        { parentId: parent.id, rootRequestId: row.requestId });
      if (!created.created) break;
      parent = created.request;
      currentResult = await this.dispatch(parent, alternate, candidate, nextPrepared, authority,
        Math.min(deadlineAt, this.now() + candidate.timeoutMs), signal, researchFence);
      if (currentResult.status === 'SETTLED') break;
    }
    return parent.id === row.id ? currentResult : this.linkedResult(await this.findRequest(row.callerService, row.requestId));
  }

  private async resolveCapabilityProfile(capability: AiCapability, authorityActive: boolean,
    candidates: ProviderProfile[] | undefined = undefined, startIndex = 0,
    authoritySnapshot?: Authority | null):
    Promise<{ profile: ProviderProfile; state: CapacityState; candidates: Array<{ alias: string; state: CapacityState }> }> {
    candidates ??= this.operationalCandidates(capability, await this.governedCandidates(capability, authorityActive));
    const first = candidates[0];
    if (!first) throw new AiCapabilityError('UNAVAILABLE');
    if (!Number.isSafeInteger(startIndex) || startIndex < 0 || startIndex >= candidates.length) throw new AiCapabilityError('UNAVAILABLE');
    const checked: Array<{ alias: string; state: CapacityState }> = [];
    const tiers: Array<Array<{ profile: ProviderProfile; index: number }>> = [];
    const tierByModel = new Map<string, number>();
    candidates.forEach((profile, index) => {
      const key = profile.model ?? '';
      let tierIdx = tierByModel.get(key);
      if (tierIdx === undefined) {
        tierIdx = tiers.length;
        tierByModel.set(key, tierIdx);
        tiers.push([]);
      }
      tiers[tierIdx]!.push({ profile, index });
    });
    for (const tier of tiers) {
      const tierStart = startIndex % tier.length;
      for (let offset = 0; offset < tier.length; offset += 1) {
        const { profile, index } = tier[(tierStart + offset) % tier.length]!;
        if (!profile.enabled) continue;
        const state = await this.capacityAvailability(profile, authoritySnapshot);
        checked.push({ alias: String.fromCharCode(65 + index), state });
        if (state === 'AVAILABLE' || state === 'GLOBAL_SPEND_SAFETY' || state === 'COMMON_UNAVAILABLE') {
          return { profile, state, candidates: checked };
        }
      }
    }
    const state: CapacityState = checked.length && checked.every((candidate) => candidate.state === 'PROJECT_QUOTA_EXCEEDED')
      ? 'PROJECT_QUOTA_EXCEEDED' : checked.length && checked.every(candidate => ['PROJECT_PROVIDER_HOLD', 'PROJECT_QUOTA_EXCEEDED'].includes(candidate.state))
        ? 'PROJECT_PROVIDER_HOLD' : 'PROJECT_UNAVAILABLE';
    return { profile: first, state, candidates: checked };
  }

  private operationalCandidates(_capability: AiCapability, candidates: ProviderProfile[]): ProviderProfile[] { return candidates; }

  private governanceFeature(capability: AiCapability, _operation?: AiCapabilityRequest['operation']): GovernanceFeature | undefined {
    return governanceFeatureFor(capability);
  }

  private async assertGovernanceEnabled(capability: AiCapability, operation?: AiCapabilityRequest['operation']): Promise<void> {
    if (!this.governance) return;
    const feature = this.governanceFeature(capability, operation);
    if (!feature) return;
    try { await this.governance.assertEnabled(feature); }
    catch (error) { if ((error as { code?: string }).code === 'AI_FEATURE_DISABLED') throw new AiCapabilityError('AI_FEATURE_DISABLED');
      throw new AiCapabilityError('UNAVAILABLE'); }
  }

  private async assertActorAccess(request: AiCapabilityRequest, _profile: ProviderProfile): Promise<void> {
    if (!this.agentAccounts || !['companion-text', 'operator-decision', 'career-intelligence', 'research-text'].includes(request.purpose)) return;
    const owner = await this.persistedCapabilityOwner(request).catch(() => undefined);
    const actorId = owner?.ownerId ?? request.provenance.actorId
      ?? (request.purpose === 'career-intelligence' && request.resource?.kind === 'CAREER_PROFILE' ? request.resource.id : undefined);
    if (!actorId) throw new AiCapabilityError('FORBIDDEN');
    try { await this.agentAccounts.assertActive({ userId: actorId, userRole: '', traceId: request.provenance.traceId ?? request.requestId }); }
    catch { throw new AiCapabilityError('FORBIDDEN'); }
  }

  private async governedCandidates(capability: AiCapability, authorityActive: boolean,
    operation?: AiCapabilityRequest['operation'], routing?: AgentRoutingCandidateRequest): Promise<ProviderProfile[]> {
    const candidates = this.registry.getCapabilityCandidates(capability, authorityActive, routing, operation);
    const ordered = candidates;
    let governanceRevision = 0;
    if (this.governance) {
      const { config, revision } = await this.governance.read();
      governanceRevision = revision;
      const feature = this.governanceFeature(capability, operation);
      if (feature && !config.features[feature].enabled) return [];
    }
    const manifest = this.qualificationRuntime?.manifest;
    if (manifest?.qualificationProvider === 'DEEPSEEK') {
      const pin = manifest.pinnedRoute;
      const pricing = manifest.deepseekOperatorPricing;
      if (capability !== 'operator-decision' || !pin || !pricing || routing || !candidates[0]) return [];
      const env = { ...process.env, AI_QUALIFICATION_MODE: undefined };
      const profile = loadDeepSeekServingProfile({ ...candidates[0], configured: true, agentRoutingEnabled: false },
        authorityActive, env);
      if (!profile || profile.model !== pin.model || profile.projectId !== pin.projectId || profile.profileVersion !== pin.profileVersion
        || profile.termsVersion !== manifest.admissions?.operator?.consent.termsVersion) return [];
      return [{ ...profile, pricing: { ...profile.pricing, inputMicrosPerMillion: BigInt(pricing.inputMicrosPerMillion),
        outputMicrosPerMillion: BigInt(pricing.outputMicrosPerMillion) } }];
    }
    if (candidates.length && candidates.every(candidate => candidate.eligibilityState === 'QUALIFICATION_ONLY')) return candidates;
    const configured = candidates.filter(candidate => candidate.configured && candidate.routeVersion);
    const textRoutes = configured.filter(candidate => candidate.provider === 'groq' || candidate.provider === 'deepseek');
    if (textRoutes.length < 2) return ordered;
    const chainBinding = [governanceRevision, textRoutes.map(candidate => [candidate.provider, candidate.logicalModelId ?? candidate.model,
      candidate.accountAlias, candidate.gatewayId, candidate.routeVersion, candidate.termsVersion])];
    const chainVersion = `ai-text-chain-v1@${createHash('sha256').update(JSON.stringify(chainBinding)).digest('hex').slice(0, 32)}`;
    return ordered.map(candidate => textRoutes.includes(candidate) ? { ...candidate, profileVersion: chainVersion } : candidate);
  }

  private recordCapacityFailure(capability: AiCapability, requestId: string,
    resolution: { state: CapacityState; candidates: Array<{ alias: string; state: CapacityState }> }): void {
    const code = resolution.state === 'GLOBAL_SPEND_SAFETY' ? 'GLOBAL_SPEND_SAFETY'
      : resolution.state === 'COMMON_UNAVAILABLE' ? 'PROVIDER_AUTHORITY_UNAVAILABLE' : 'ALL_PROJECTS_CAPACITY_UNAVAILABLE';
    console.warn('[AiCapabilityService] provider admission unavailable', {
      code, correlationId: requestId, capability,
      pools: resolution.candidates.map(({ alias, state }) => ({ project: alias, reason: state })),
    });
  }

  private async capacityAvailability(profile: ProviderProfile, authoritySnapshot?: Authority | null): Promise<CapacityState> {
    return (await this.capacityAvailabilityDetailed(profile, authoritySnapshot)).state;
  }

  private async capacityAvailabilityDetailed(
    profile: ProviderProfile,
    authoritySnapshot?: Authority | null,
  ): Promise<{ state: CapacityState; retryAtMs?: number; waitDimension?: string }> {
    if (!profile.enabled || !profile.projectId || !profile.model) return { state: 'PROJECT_UNAVAILABLE' };
    try {
      if (profile.provider === 'groq' || profile.provider === 'deepseek' || profile.provider === 'vibi') {
        if (!await this.quota.isAvailable()) return { state: 'COMMON_UNAVAILABLE' };
        const capacity = await this.inspectGroqCapacity(this.prisma, profile, this.groqAccountPool(profile), 1);
        if (capacity.ok) return { state: 'AVAILABLE' };
        if (capacity.kind === 'WAIT_CAPACITY') return { state: capacity.dimension === 'COOLDOWN' ? 'PROJECT_PROVIDER_HOLD' : 'PROJECT_QUOTA_EXCEEDED',
          retryAtMs: capacity.retryAtMs, waitDimension: capacity.dimension };
        return { state: capacity.kind === 'UNAVAILABLE' && capacity.reason === 'COST_ANOMALY' ? 'GLOBAL_SPEND_SAFETY' : 'PROJECT_UNAVAILABLE' };
      }
      if (!profile.limits || !geminiRoutingEnabled()) return { state: 'PROJECT_UNAVAILABLE' };
      const nowMs = this.now();
      const pool = geminiQuotaPoolKey(profile.projectId, profile.quotaBucketId ?? profile.model);
      const window = geminiQuotaWindow(nowMs);
      const authority = authoritySnapshot === undefined
        ? await this.prisma.aiRuntimeAuthority.findUnique({ where: { id: 'ai' }, select: { generation: true, quotaCheckpoint: true } })
        : authoritySnapshot;
      if (!authority) return { state: 'COMMON_UNAVAILABLE' };
      const checkpoint = parseQuotaCheckpoint(authority.quotaCheckpoint);
      const entry = checkpoint.pools[pool];
      const routingMissing = Boolean(profile.routingGroup && (!entry || entry.pacificDay !== window.pacificDay));
      const projectHold = Boolean(entry?.pacificDay === window.pacificDay && entry.source === 'HOLD');
      if (routingMissing || projectHold) {
        return routingMissing
          ? { state: 'PROJECT_UNAVAILABLE' }
          : { state: 'PROJECT_PROVIDER_HOLD', retryAtMs: nowMs + 60_000, waitDimension: 'PROVIDER_HOLD' };
      }

      const inspectFn = this.quota.inspectCapacityWithRetry
        ? this.quota.inspectCapacityWithRetry.bind(this.quota)
        : this.quota.inspectCapacity.bind(this.quota);
      const quota = await inspectFn({
          projectId: profile.projectId,
          quotaBucketId: profile.quotaBucketId,
          model: profile.model as GeminiModel,
          limits: profile.limits,
          nowMs,
          recover: () => this.readQuotaRecovery(pool, window, authority),
        });
      if (!quota.available) {
        if (quota.reason === 'UNAVAILABLE') {
          return { state: await this.quota.isAvailable() ? 'PROJECT_UNAVAILABLE' : 'COMMON_UNAVAILABLE' };
        }
        const retryAtMs = 'retryAtMs' in quota && typeof quota.retryAtMs === 'number' ? quota.retryAtMs : undefined;
        return { state: 'PROJECT_QUOTA_EXCEEDED', ...(retryAtMs !== undefined ? { retryAtMs } : {}), waitDimension: quota.reason };
      }
      return { state: 'AVAILABLE' };
    } catch { return { state: 'COMMON_UNAVAILABLE' }; }
  }

  private async readQuotaRecovery(
    pool: string,
    window: ReturnType<typeof geminiQuotaWindow>,
    authoritySnapshot?: Pick<Authority, 'generation' | 'quotaCheckpoint'> | null,
  ): Promise<GeminiQuotaRecovery | null> {
    const authority = authoritySnapshot === undefined
      ? await this.prisma.aiRuntimeAuthority.findUnique({ where: { id: 'ai' }, select: { generation: true, quotaCheckpoint: true } })
      : authoritySnapshot;
    if (!authority) return null;
    const checkpoint = parseQuotaCheckpoint(authority.quotaCheckpoint);
    let entry = checkpoint.pools[pool];
    if (!entry || entry.pacificDay !== window.pacificDay) {
      entry = { pacificDay: window.pacificDay, minuteWindow: window.minuteWindow, dayRequests: 0, minuteRequests: 0, minuteTokens: 0,
        source: 'FRESH_DAY', generation: 0, capturedAt: new Date(this.now()).toISOString() };
    } else if (entry.source === 'HOLD') return null;
    return this.quotaRecoveryFromAttempts(this.prisma, pool, window, entry);
  }

  private async quotaRecoveryFromAttempts(tx: Prisma.TransactionClient, pool: string, window: ReturnType<typeof geminiQuotaWindow>,
    entry: QuotaCheckpointEntry): Promise<GeminiQuotaRecovery> {
    const attempts = await tx.aiProviderAttempt.findMany({ where: { quotaPool: pool, quotaPacificDay: window.pacificDay,
      OR: [{ dispatchState: { in: ['RESERVED', 'DISPATCHING', 'SETTLED', 'UNKNOWN'] } },
        { dispatchState: 'NOT_SENT', outcome: 'QUOTA_PENDING' }] }, select: {
      attemptId: true, phase: true, dispatchState: true, quotaMinuteWindow: true, reservedInputTokens: true,
      reservedOutputTokens: true, outcome: true, settledAt: true,
      request: { select: { dispatchGeneration: true } },
    } }) as Array<any>;
    const counted = attempts.filter((attempt) => entry.source === 'JOURNAL'
      ? attempt.request?.dispatchGeneration >= entry.generation
      : entry.source !== 'CUTOVER' || attempt.request?.dispatchGeneration >= entry.generation || attempt.dispatchState !== 'SETTLED');
    const minuteAttempts = counted.filter((attempt) => attempt.quotaMinuteWindow === BigInt(window.minuteWindow));
    let cooldownUntil = 0;
    for (const attempt of counted) {
      const encoded = typeof attempt.outcome === 'string' ? /(?:^|\|)COOLDOWN_UNTIL[_=](\d+)(?:\||$)/u.exec(attempt.outcome) : null;
      if (encoded) cooldownUntil = Math.max(cooldownUntil, Number(encoded[1]));
    }
    const anchorDay = entry.source === 'CUTOVER' || entry.source === 'JOURNAL' ? entry.dayRequests : 0;
    const anchorMinute = (entry.source === 'CUTOVER' || entry.source === 'JOURNAL') && entry.minuteWindow === window.minuteWindow ? entry.minuteRequests : 0;
    const anchorTokens = (entry.source === 'CUTOVER' || entry.source === 'JOURNAL') && entry.minuteWindow === window.minuteWindow ? entry.minuteTokens : 0;
    return { dayRequests: anchorDay + counted.length,
      minuteRequests: anchorMinute + minuteAttempts.length,
      minuteTokens: anchorTokens + minuteAttempts.reduce((sum, attempt) => sum + (attempt.phase === 'GENERATE'
        ? (attempt.reservedInputTokens ?? 0) : 0), 0),
      cooldownUntil, attemptIds: counted.map((attempt) => attempt.attemptId) };
  }

  private async recoverQuota(pool: string, window: ReturnType<typeof geminiQuotaWindow>): Promise<GeminiQuotaRecovery | null> {
    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM ai_runtime_authorities WHERE id = 'ai' FOR UPDATE`;
      const authority = await tx.aiRuntimeAuthority.findUnique({ where: { id: 'ai' }, select: { generation: true, quotaCheckpoint: true } });
      if (!authority) return null;
      const checkpoint = parseQuotaCheckpoint(authority.quotaCheckpoint);
      let entry = checkpoint.pools[pool];
      if (!entry || entry.pacificDay !== window.pacificDay) {
        entry = { pacificDay: window.pacificDay, minuteWindow: window.minuteWindow, dayRequests: 0, minuteRequests: 0, minuteTokens: 0,
          source: 'FRESH_DAY', generation: 0, capturedAt: new Date(this.now()).toISOString() };
        checkpoint.pools[pool] = entry;
        await tx.aiRuntimeAuthority.update({ where: { id: 'ai' }, data: { quotaCheckpoint: checkpoint as Prisma.InputJsonValue } });
      } else if (entry.source === 'HOLD') return null;
      return this.quotaRecoveryFromAttempts(tx, pool, window, entry);
    });
  }

  private async markDispatched(row: any, attempt: any, generation: number,
    researchFence?: { taskId: string; workflowEpoch: number; leaseToken: number; inferenceWorkflowEpoch?: number },
    capabilityRequest?: AiCapabilityRequest,
    preparedMaxOutputTokens?: number,
    groq?: { profile: ProviderProfile; pool: string; reservedTokens: number },
    preparedInputTokens?: number,
    providerProfile?: ProviderProfile): Promise<void> {
    const changed = await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM ai_runtime_authorities WHERE id = 'ai' FOR UPDATE`;
      if (typeof tx.$executeRaw === 'function') await tx.$executeRaw`SELECT pg_advisory_xact_lock(708281119)`;
      const authority = await tx.aiRuntimeAuthority.findUnique({ where: { id: 'ai' }, select: { generation: true, state: true } });
      if (!authority || authority.generation !== generation || authority.state !== 'ACTIVE') return false;
      const request = await tx.aiProviderRequest.findUnique({
        where: { id: row.id },
        select: { id: true, dispatchGeneration: true, capability: true, callerService: true, requestId: true, inputHash: true,
          ownerResourceRef: true, provider: true, deadlineAt: true, projectId: true, model: true, profileVersion: true, routingSnapshot: true },
      });
      if (!request || request.dispatchGeneration !== generation || request.provider === 'gemini' && !geminiRoutingEnabled()) return false;
      const binding = isRecord(request.routingSnapshot) ? request.routingSnapshot : undefined;
      if (request.provider === 'deepseek' && binding?.gatewayId !== undefined) {
        const profile = groq?.profile;
        if (!profile || profile.provider !== 'deepseek' || binding.logicalModelId !== profile.logicalModelId
          || binding.gatewayId !== profile.gatewayId || binding.routeVersion !== profile.routeVersion
          || binding.accountAlias !== profile.accountAlias || binding.model !== profile.model
          || binding.profileVersion !== profile.profileVersion || binding.termsVersion !== profile.termsVersion) return false;
      }
      const feature = capabilityRequest && this.governanceFeature(capabilityRequest.purpose, capabilityRequest.operation);
      if (this.governance && capabilityRequest && feature) {
        try {
          await this.governance.assertEnabled(feature,
            tx as unknown as Pick<PrismaService, 'aiGovernanceConfig'>);
        } catch { return false; }
      }
      let dispatchUntil = request.deadlineAt?.getTime() ?? Number.MAX_SAFE_INTEGER;
      if (request.provider === 'vibi' && request.callerService === VIBI_QUALIFICATION_CALLER) {
        if (process.env.AI_QUALIFICATION_MODE !== 'VIBI' || request.callerService !== VIBI_QUALIFICATION_CALLER
          || !capabilityRequest || groq?.profile.provider !== 'vibi' || process.env.AI_PROVIDER_DISPATCH_ENABLED === 'false') return false;
        let grant: VibiQualificationGrant;
        try {
          grant = loadVibiQualificationGrant(process.env, this.now());
          authorizeVibiQualificationCase(grant, capabilityRequest, request.model as VibiModel, this.now());
        } catch { return false; }
        const snapshot = request.routingSnapshot;
        if (!isRecord(snapshot) || snapshot.vibiQualificationGrantHash !== serviceBodyHash(grant)
          || snapshot.routeVersion !== groq.profile.routeVersion) return false;
        dispatchUntil = Math.min(dispatchUntil, grant.expiresAt);
      }
      const fencedTaskId = researchFence?.taskId;
      const vibiServing = request.provider === 'vibi' && request.callerService !== VIBI_QUALIFICATION_CALLER;
      const vibiResearch = vibiServing && request.capability === 'research-text';
      const vibiGeneralFallback = vibiServing && ['companion-text', 'operator-decision'].includes(request.capability);
      if (vibiServing && (geminiRoutingEnabled() || request.callerService !== 'ai-service'
        || !capabilityRequest || capabilityRequest.dataPolicy !== 'GENERAL'
        || groq?.profile.provider !== 'vibi' || process.env.AI_PROVIDER_DISPATCH_ENABLED === 'false'
        || (!vibiResearch && !vibiGeneralFallback)
        || (vibiResearch && !fencedTaskId))) return false;
      if (fencedTaskId) {
        await tx.$queryRaw`SELECT id FROM research_tasks WHERE id = ${fencedTaskId} FOR UPDATE`;
        const task = await tx.researchTask.findUnique({
          where: { id: fencedTaskId },
          select: {
            id: true,
            requestId: true,
            input: true,
            acceptedAt: true,
            conversationId: true,
            parentRequestId: true,
            status: true,
            writerGeneration: true,
            workflowEpoch: true,
            leaseToken: true,
            leaseUntil: true,
            deadlineAt: true,
            ownerId: true,
            sourcePolicyVersion: true,
            usageJournal: true,
          },
        });
        const nowMs = this.now();
        const sessionCheck = task
          ? evaluateResearchExecutionSessionAndWindow({
              acceptedAt: task.acceptedAt,
              nowMs,
              usageJournal: task.usageJournal,
              currentExecutionSessionId: resolveCurrentResearchExecutionSessionId(generation),
            })
          : { allowed: false as const, reason: 'RESEARCH_EXECUTION_SESSION_STALE' as const };
        if (
          !task ||
          task.writerGeneration !== generation ||
          !['QUEUED', 'PLANNING', 'COLLECTING', 'VERIFYING', 'SYNTHESIZING'].includes(task.status) ||
          task.deadlineAt.getTime() <= nowMs ||
          !task.leaseUntil ||
          task.leaseUntil.getTime() <= nowMs ||
          !sessionCheck.allowed
        ) {
          return false;
        }
        dispatchUntil = Math.min(
          dispatchUntil,
          task.leaseUntil.getTime(),
          task.deadlineAt.getTime(),
          task.acceptedAt.getTime() + RESEARCH_MODEL_DISPATCH_MAX_AGE_MS,
        );
        const vibiAuthorization = vibiResearch && process.env.NEXEDU_VIBI_RESEARCH_GRANT_JSON
          ? loadVibiResearchTaskAuthorization(task, process.env, nowMs)
          : undefined;
        if (vibiResearch) {
          const snapshot = isRecord(request.routingSnapshot) ? request.routingSnapshot : undefined;
          const profile = groq!.profile;
          const input = capabilityRequest?.input;
          if (!input) return false;
          if (process.env.NEXEDU_VIBI_RESEARCH_GRANT_JSON) {
            if (!vibiAuthorization || !snapshot || snapshot.vibiResearchGrantHash !== vibiAuthorization.grantHash
              || snapshot.routeVersion !== profile.routeVersion || capabilityRequest?.consent.profileVersion !== profile.profileVersion
              || capabilityRequest?.consent.termsVersion !== profile.termsVersion
              || vibiAuthorization.profileVersion !== profile.profileVersion || vibiAuthorization.termsVersion !== profile.termsVersion
              || vibiAuthorization.accountAlias !== profile.accountAlias || vibiAuthorization.model !== profile.model) return false;
          } else if (capabilityRequest?.consent.profileVersion !== profile.profileVersion
            || capabilityRequest?.consent.termsVersion !== profile.termsVersion) {
            return false;
          }
          for (const field of [input.evidenceRefs, input.selectedExcerpts, input.evidencePacket]) {
            if (field === undefined) continue;
            const evidence = researchEvidenceV1Schema.array().safeParse(field);
            if (!evidence.success || evidence.data.some(item =>
              (vibiAuthorization && !vibiAuthorization.allowedPublisherKeys.includes(item.publisherKey))
              || !isResearchEvidenceProviderExportable(item, nowMs))) return false;
          }
          if (vibiAuthorization) {
            const grantScope = { request: { provider: 'vibi', routingSnapshot: {
              path: ['vibiResearchGrantHash'], equals: vibiAuthorization.grantHash,
            } } };
            const usage = await tx.aiProviderAttempt.groupBy({
              by: ['dispatchState'],
              where: { ...grantScope, dispatchState: { in: ['RESERVED', 'DISPATCHING', 'SETTLED', 'UNKNOWN'] } },
              _count: { _all: true },
              _sum: { reservedUsdMicros: true, observedUsdMicros: true },
            });
            const committed = usage.reduce((total, group) => total
              + ((group.dispatchState === 'SETTLED' ? group._sum.observedUsdMicros : group._sum.reservedUsdMicros) ?? 0n), 0n);
            if (usage.some(group => group.dispatchState === 'UNKNOWN')
              || usage.reduce((total, group) => total + group._count._all, 0) > vibiAuthorization.maxPhysicalCalls
              || committed > BigInt(vibiAuthorization.maxUsdMicros)) return false;
            dispatchUntil = Math.min(dispatchUntil, vibiAuthorization.expiresAt);
          }
        }
        if (researchFence) {
          if (task.workflowEpoch !== researchFence.workflowEpoch || task.leaseToken !== researchFence.leaseToken) {
            return false;
          }
          const journal = isRecord(task.usageJournal) ? task.usageJournal : undefined;
          if (request.capability === 'research-text') {
            if (!capabilityRequest || capabilityRequest.purpose !== 'research-text'
              || capabilityRequest.resource?.kind !== 'RESEARCH_TASK'
              || capabilityRequest.resource.id !== fencedTaskId) return false;
            const usesLangGraphOnlySchema = ['research.plan.v2', 'research.next-action.v1']
              .includes(capabilityRequest.inputSchema);
            const usesV2Schema = ['research.plan.v2', 'research.next-action.v1', 'research.analyze.v2', 'research.synthesize.v1', 'research.synthesize.v2', 'research.review.v1']
              .includes(capabilityRequest.inputSchema);
            if (journal?.version === 2 && journal?.engine === 'LANGGRAPH_V2' && usesV2Schema) {
              await this.assertResearchV2DispatchBudget(tx, task, request, attempt, researchFence, capabilityRequest,
                preparedMaxOutputTokens, vibiAuthorization, preparedInputTokens, providerProfile);
            } else if (vibiResearch) {
              return false;
            } else if (journal?.engine === 'LANGGRAPH_V1' || researchFence.inferenceWorkflowEpoch !== undefined || usesLangGraphOnlySchema) {
              await this.assertResearchDispatchBudget(tx, task, request, attempt, researchFence, capabilityRequest,
                preparedMaxOutputTokens);
            }
          }
        }
      } else if (request.capability === 'research-text' && request.callerService !== GROQ_QUALIFICATION_CALLER
        && request.callerService !== VIBI_QUALIFICATION_CALLER) {
        return false;
      }
      const demoBinding = isRecord(request.routingSnapshot) ? request.routingSnapshot.researchDemoGrantHash : undefined;
      if (demoBinding && !capabilityRequest?.resource) return false;
      const configuredDemo = researchDemoGrant();
      if ((demoBinding || configuredDemo && capabilityRequest?.provenance.conversationId === configuredDemo.definition.conversationId)
        && capabilityRequest?.resource
        && ['research-text', 'companion-text'].includes(request.capability)) {
        const resource = capabilityRequest.resource;
        if (resource.kind === 'COMPANION_TURN') {
          await tx.$queryRaw`SELECT id FROM learning_companion_turns WHERE id = ${resource.id} FOR UPDATE`;
        }
        const owner = await this.persistedCapabilityOwner(capabilityRequest, tx);
        const demo = await this.authorizeResearchDemo(capabilityRequest, owner, request.callerService,
          request.provider === 'gemini' ? 'default' : 'backup', tx);
        if (demoBinding !== (demo ? serviceBodyHash(demo.definition) : undefined)) return false;
        if (demo) {
          if (resource.kind === 'COMPANION_TURN') {
            const turn = await tx.learningCompanionTurn.findUnique({ where: { id: resource.id },
              select: { revision: true, writerGeneration: true, status: true, leaseUntil: true, conversation: { select: { status: true } } } });
            if (!turn || turn.revision !== resource.revision || turn.writerGeneration !== generation || turn.status !== 'RUNNING'
              || !turn.leaseUntil || turn.leaseUntil.getTime() <= this.now() || turn.conversation.status !== 'ACTIVE') return false;
            dispatchUntil = Math.min(dispatchUntil, turn.leaseUntil.getTime());
          }
          dispatchUntil = Math.min(dispatchUntil, demo.expiresAt);
          const pin = request.capability === 'research-text' ? demo.definition.research : demo.definition.companion;
          const preferred = isRecord(capabilityRequest.options) && typeof capabilityRequest.options.preferredModel === 'string'
            ? capabilityRequest.options.preferredModel
            : undefined;
          const allowedModels = AI_POLICY.geminiTaskChains[request.capability as AiCapability] as readonly string[] | undefined;
          const modelAllowed = request.model === pin.model
            || Boolean(preferred && request.model === preferred && allowedModels?.includes(request.model));
          if (request.projectId !== pin.projectId || !modelAllowed || request.profileVersion !== pin.profileVersion) return false;
          await this.assertDemoDispatchBudget(tx, demo, request, attempt.id, resource, Boolean(preferred));
        }
      }
      const studyBinding = isRecord(request.routingSnapshot) ? request.routingSnapshot.researchStudyGrantHash : undefined;
      if (studyBinding || process.env.NEXEDU_AGENT_RESEARCH_STUDY_GRANT_JSON !== undefined) {
        if (!studyBinding || !capabilityRequest?.resource) return false;
        const resource = capabilityRequest.resource;
        const owner = await this.persistedCapabilityOwner(capabilityRequest, tx);
        const study = await this.authorizeResearchStudy(capabilityRequest, owner, request.callerService,
          request.provider === 'gemini' ? 'default' : 'backup', tx);
        if (studyBinding !== study?.grantHash) return false;
        if (study) {
          if (typeof (tx as any).$executeRaw === 'function') {
            await (tx as any).$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${study.grantHash}))`;
          } else if (typeof (tx as any).$queryRaw === 'function') {
            await (tx as any).$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${study.grantHash}))::text`;
          }
          dispatchUntil = Math.min(dispatchUntil, study.grant.expiresAt);
          const pin = study.grant.definition.route;
          if (request.projectId !== pin.projectId || request.model !== pin.model || request.profileVersion !== pin.profileVersion) {
            return false;
          }
          await this.assertStudyDispatchBudget(tx, study.grant, study.grantHash, study.studyCase, request, attempt.id, resource, preparedMaxOutputTokens);
          if (!isAllowRecordActiveForGrant(study.grant, readResearchStudyAllowRecord(), this.now())) return false;
        }
      }
      if (groq) await this.assertGroqQuota(tx, groq.profile, groq.pool, groq.reservedTokens);
      if (dispatchUntil !== Number.MAX_SAFE_INTEGER && dispatchUntil <= this.now()) return false;
      const result = await tx.aiProviderAttempt.updateMany({ where: { id: attempt.id, dispatchState: 'RESERVED' }, data: { dispatchState: 'DISPATCHING' } });
      if (!result.count) return false;
      await tx.aiProviderRequest.updateMany({ where: { id: row.id, dispatchGeneration: generation }, data: { status: 'RUNNING' } });
      return true;
    }, { timeout: 15_000 });
    if (!changed) throw new AiCapabilityError('UNAVAILABLE');
  }

  private async inspectGroqCapacity(
    tx: Prisma.TransactionClient,
    profile: ProviderProfile,
    pool: string,
    reservedTokens: number,
  ): Promise<GroqCapacityInspectionResult> {
    const limits = profile.limits;
    if (!limits && !(['deepseek', 'vibi'].includes(profile.provider) && profile.eligibilityState === 'ENABLED')) {
      return { ok: false, kind: 'UNAVAILABLE', reason: 'NOT_CONFIGURED' };
    }
    const now = this.now();
    const vibi = profile.provider === 'vibi' || profile.provider === 'deepseek';
    const poolScope = { quotaPool: pool, request: { provider: profile.provider }, phase: 'GENERATE' as const };
    const chargeable = { dispatchState: { in: ['DISPATCHING', 'SETTLED', 'UNKNOWN'] as ('DISPATCHING' | 'SETTLED' | 'UNKNOWN')[] } };
    const anomaly = await tx.aiProviderAttempt.findFirst({ where: { ...poolScope,
      OR: [...(profile.provider === 'vibi' ? [{ outcome: 'VIBI_ACCOUNTING_LIMIT_EXCEEDED' }] : []),
        { outcome: 'GROQ_COST_MALFORMED_UNRECONCILED' },
        { outcome: { contains: '|COST=MALFORMED' } }, { outcome: { endsWith: '|COST_ANOMALY=UNRECONCILED' } }],
    }, select: { id: true } });
    if (anomaly) return { ok: false, kind: 'UNAVAILABLE', reason: 'COST_ANOMALY' };
    if (limits && reservedTokens > limits.tpm) {
      return { ok: false, kind: 'REQUEST_TOO_LARGE', maxWindowTokens: limits.tpm };
    }
    const attempts = await tx.aiProviderAttempt.findMany({ where: { ...poolScope, ...chargeable,
      deadlineAt: { gt: new Date(now - 86_400_000) } },
    select: { createdAt: true, settledAt: true, deadlineAt: true, observedInputTokens: true, observedOutputTokens: true,
      reservedInputTokens: true, reservedOutputTokens: true, outcome: true } });
    const attemptTimeMs = (item: typeof attempts[number]) => (item.settledAt ?? item.deadlineAt ?? item.createdAt).getTime();
    const tokenCount = (item: typeof attempts[number]) => (item.observedInputTokens ?? item.reservedInputTokens ?? 0)
      + (item.observedOutputTokens ?? item.reservedOutputTokens ?? 0);
    const minute = attempts.filter(item => attemptTimeMs(item) > now - 60_000);
    const cooldowns = await tx.aiProviderAttempt.findMany({ where: { ...poolScope,
      outcome: { contains: '|RETRY_UNTIL=' }, settledAt: { gt: new Date(now - 999_999_000) } },
    select: { outcome: true } });
    let cooldownUntil = 0;
    for (const item of cooldowns) {
      const until = /\|RETRY_UNTIL=(\d{1,16})(?:\||$)/u.exec(item.outcome ?? '');
      if (until) cooldownUntil = Math.max(cooldownUntil, Number(until[1]));
    }
    if (cooldownUntil > now) {
      return { ok: false, kind: 'WAIT_CAPACITY', dimension: 'COOLDOWN', retryAtMs: cooldownUntil };
    }
    if (!limits) return { ok: true, remainingMinuteTokens: Infinity, remainingDayTokens: Infinity,
      remainingMinuteRequests: Infinity, remainingDayRequests: Infinity };
    const minuteTokens = minute.reduce((sum, item) => sum + tokenCount(item), 0);
    if (minute.length >= limits.rpm || minuteTokens + reservedTokens > limits.tpm) {
      const oldestMinuteMs = minute.length > 0 ? Math.min(...minute.map(attemptTimeMs)) : now;
      return {
        ok: false,
        kind: 'WAIT_CAPACITY',
        dimension: minute.length >= limits.rpm ? 'RPM' : 'TPM',
        retryAtMs: Math.max(now + 1_000, oldestMinuteMs + 61_000),
      };
    }
    return {
      ok: true,
      remainingMinuteTokens: Math.max(0, limits.tpm - minuteTokens),
      remainingDayTokens: Infinity,
      remainingMinuteRequests: Math.max(0, limits.rpm - minute.length),
      remainingDayRequests: Infinity,
    };
  }

  private async assertGroqQuota(tx: Prisma.TransactionClient, profile: ProviderProfile, pool: string, reservedTokens: number): Promise<void> {
    const cap = await this.inspectGroqCapacity(tx, profile, pool, reservedTokens);
    if (cap.ok) return;
    if (cap.kind === 'UNAVAILABLE') {
      throw new AiCapabilityError(cap.reason === 'COST_ANOMALY' ? 'FORBIDDEN' : 'UNAVAILABLE');
    }
    throw new BudgetLimitError();
  }

  private async waitForGroqReadCapacity(profile: ProviderProfile, pool: string, reservedTokens: number,
    deadlineAt: number, signal?: AbortSignal): Promise<void> {
    while (true) {
      signal?.throwIfAborted();
      const capacity = await this.inspectGroqCapacity(this.prisma, profile, pool, reservedTokens);
      if (capacity.ok || capacity.kind !== 'WAIT_CAPACITY' || !['TPM', 'RPM'].includes(capacity.dimension)) return;
      if (capacity.retryAtMs + 2_000 >= deadlineAt
        || !await this.waitForQuotaDependencyRetry(deadlineAt, signal, Math.max(1, capacity.retryAtMs - this.now()))) {
        throw new BudgetLimitError();
      }
    }
  }

  async submitResearchV2Step(
    callerService: string,
    rawRequest: unknown,
    scopes: readonly string[],
    signal: AbortSignal | undefined,
    researchFence: { taskId: string; workflowEpoch: number; leaseToken: number },
    options?: { providerPin?: 'gemini' | 'groq' | 'deepseek' | 'vibi'; interactiveReserveTokens?: number },
  ): Promise<ResearchV2StepSubmissionResult> {
    if (this.qualificationRuntime?.mode === 'CHECK' || process.env.NEXEDU_AGENT_OWNER_CREATE_GRANT_JSON !== undefined) {
      return { kind: 'FAILED', reason: 'FORBIDDEN' };
    }
    const parsed = aiCapabilityRequestSchema.safeParse(rawRequest);
    if (!parsed.success || parsed.data.purpose !== 'research-text' || parsed.data.dataPolicy !== 'GENERAL') {
      return { kind: 'FAILED', reason: 'INVALID_INPUT' };
    }
    const request = parsed.data;
    try {
      this.assertCaller(callerService, request, scopes);
      this.assertProvenance(callerService, request);
      if (!inputHashMatches(request.input, request.inputHash)) throw new AiCapabilityError('INVALID_INPUT');
      this.assertDataPolicy(callerService, request);
    } catch (error) {
      return { kind: 'FAILED', reason: error instanceof AiCapabilityError ? error.code : 'FORBIDDEN' };
    }

    const persistedOwner = request.resource?.kind === 'RESEARCH_TASK'
      ? await this.persistedCapabilityOwner(request).catch(() => undefined)
      : undefined;
    if (!persistedOwner) return { kind: 'FAILED', reason: 'FORBIDDEN' };
    const devSession = developmentSession();
    if (devSession && (!devSession.allows(persistedOwner.ownerId, this.now(), 'COMPANION')
      || (persistedOwner.acceptedAt?.getTime() ?? 0) < devSession.startsAt)) {
      return { kind: 'FAILED', reason: 'FORBIDDEN' };
    }

    const payloadHash = requestPayloadHash(request);
    const prior = await this.findRequest(callerService, request.requestId);
    if (prior) {
      if (prior.inputHash !== payloadHash) return { kind: 'FAILED', reason: 'REQUEST_MISMATCH' };
      const linked = await this.linkedRequests(prior).catch(() => [prior]);
      const latest = linked.at(-1)!;
      const latestView = this.toView(latest);
      if (latestView.status === 'SETTLED') {
        if (latest.provider !== 'groq' && latest.provider !== 'deepseek' && latest.provider !== 'vibi' && latest.provider !== 'gemini') {
          return { kind: 'FAILED', reason: 'INTEGRITY_FAILURE' };
        }
        const stored = parseStoredResult(latest.result);
        return {
          kind: 'SETTLED',
          view: { ...latestView, requestId: request.requestId },
          provider: latest.provider,
          model: latest.model ?? '',
          ...(stored.usage && (stored.usage.cachedTokens !== undefined || stored.usage.reasoningTokens !== undefined)
            ? {
                tokenDetails: {
                  ...(stored.usage.cachedTokens !== undefined ? { cachedTokens: stored.usage.cachedTokens } : {}),
                  ...(stored.usage.reasoningTokens !== undefined ? { reasoningTokens: stored.usage.reasoningTokens } : {}),
                },
              }
            : {}),
        };
      }
      if (latestView.status === 'UNKNOWN' || latestView.status === 'RUNNING') {
        return { kind: 'BLOCKED_UNKNOWN', requestId: latest.requestId, reason: 'PROVIDER_OUTCOME_UNCERTAIN' };
      }
      return { kind: 'FAILED', reason: latestView.reason ?? 'UNAVAILABLE' };
    }

    const authority = await this.authority();
    if (!authority || authority.state !== 'ACTIVE') {
      return { kind: 'FAILED', reason: 'UNAVAILABLE' };
    }

    const nowMs = this.now();
    const sessionCheck = evaluateResearchExecutionSessionAndWindow({
      acceptedAt: persistedOwner.acceptedAt,
      nowMs,
      usageJournal: persistedOwner.usageJournal,
      currentExecutionSessionId: resolveCurrentResearchExecutionSessionId(authority.generation),
    });
    if (!sessionCheck.allowed) {
      return { kind: 'FAILED', reason: sessionCheck.reason };
    }

    const evalResult = await this.evaluateCapabilityRoutes('research-text', { authoritySnapshot: authority });
    const hasVibiGrantEnv = Boolean(process.env.NEXEDU_VIBI_RESEARCH_GRANT_JSON);
    const vibiTask = hasVibiGrantEnv && evalResult.routes.some(route => route.provider === 'vibi')
      ? await this.prisma.researchTask.findUnique({ where: { id: researchFence.taskId },
        select: { id: true, requestId: true, input: true, ownerId: true, sourcePolicyVersion: true,
          acceptedAt: true, deadlineAt: true, usageJournal: true, status: true, conversationId: true, parentRequestId: true } }) : null;
    const vibiAuth = vibiTask ? loadVibiResearchTaskAuthorization(vibiTask, process.env, nowMs) : undefined;
    const vibiEvidenceExportable = (rawIn: unknown): boolean => {
      if (!isRecord(rawIn)) return false;
      for (const field of [rawIn.evidenceRefs, rawIn.selectedExcerpts, rawIn.evidencePacket]) {
        if (field === undefined) continue;
        const parsedEv = researchEvidenceV1Schema.array().safeParse(field);
        if (!parsedEv.success || parsedEv.data.some((item) =>
          (vibiAuth && !vibiAuth.allowedPublisherKeys.includes(item.publisherKey))
          || !isResearchEvidenceProviderExportable(item, nowMs))) {
          return false;
        }
      }
      return true;
    };
    const consentMatches = (profile: ProviderProfile): boolean => {
      if (profile.provider === 'gemini') {
        return request.consent.accepted === true
          && request.consent.profileVersion === profile.profileVersion
          && request.consent.termsVersion === profile.termsVersion;
      }
      if (profile.provider === 'vibi') {
        if (hasVibiGrantEnv && !vibiAuth) return false;
        if (!vibiEvidenceExportable(request.input)) return false;
        return request.consent.accepted === true
          && request.consent.profileVersion === profile.profileVersion
          && request.consent.termsVersion === profile.termsVersion;
      }
      if (profile.provider === 'groq') {
        const matchesPrimary = request.consent.accepted === true
          && request.consent.profileVersion === profile.profileVersion
          && request.consent.termsVersion === profile.termsVersion;
        const matchesBackup = request.backupConsent?.accepted === true
          && request.backupConsent.profileVersion === profile.profileVersion
          && request.backupConsent.termsVersion === profile.termsVersion;
        return matchesPrimary || matchesBackup;
      }
      if (profile.provider === 'deepseek') {
        const matchesPrimary = request.consent.accepted === true
          && request.consent.profileVersion === profile.profileVersion
          && request.consent.termsVersion === profile.termsVersion;
        const matchesBackup = request.backupConsent?.accepted === true
          && request.backupConsent.profileVersion === profile.profileVersion
          && request.backupConsent.termsVersion === profile.termsVersion;
        return matchesPrimary || matchesBackup;
      }
      return false;
    };

    const eligibleRoutes = evalResult.routes.filter((route) => {
      if (options?.providerPin && route.provider !== options.providerPin) return false;
      if (!route.profile.enabled || !route.profile.configured) return false;
      return consentMatches(route.profile);
    });
    if (eligibleRoutes.length === 0) {
      return { kind: 'FAILED', reason: 'CONSENT_STALE' };
    }

    const primaryProvider = eligibleRoutes[0]?.provider;
    const primaryRoutes = eligibleRoutes.filter((route) => route.provider === primaryProvider);
    const backupRoutes = eligibleRoutes.filter((route) => route.provider !== primaryProvider);
    const primaryDegradedOrWaiting = primaryRoutes.length > 0
      && primaryRoutes.every((route) => route.capacityState !== 'AVAILABLE');
    const orderedRoutes = primaryDegradedOrWaiting && backupRoutes.some((route) => route.capacityState === 'AVAILABLE')
      ? [...backupRoutes, ...primaryRoutes]
      : eligibleRoutes;

    const preparedCandidates: Array<{
      route: EvaluatedCapabilityRoute;
      prepared: PreparedProviderRequest;
      estimatedWindowTokens: number;
      maxWindowTokens: number;
    }> = [];
    let maxEmptyWindowTokens = 0;

    for (const route of orderedRoutes) {
      const profile = route.profile;
      try {
        const prepared = route.provider !== 'gemini'
          ? this.groqAdapter.prepare(request, profile)
          : this.registry.prepare(request, profile);
        const maxWindowTokens = route.provider === 'groq' ? (profile.limits?.tpm ?? 8_000)
          : route.provider === 'deepseek' || route.provider === 'vibi'
            ? (profile.limits?.tpm ?? (profile.maxInputTokens + profile.maxOutputTokens))
            : Math.min(profile.maxInputTokens, profile.limits?.tpm ?? 250_000);
        maxEmptyWindowTokens = Math.max(maxEmptyWindowTokens, maxWindowTokens);
        const inputEstimate = prepared.inputEstimateTokens ?? 0;
        const estimatedWindowTokens = route.provider !== 'gemini'
          ? inputEstimate + prepared.maxOutputTokens
          : Math.ceil(Buffer.byteLength(prepared.generationBody, 'utf8') / 3);
        const fitsEmptyWindow = route.provider === 'deepseek' || route.provider === 'vibi'
          ? inputEstimate <= profile.maxInputTokens
            && prepared.maxOutputTokens <= profile.maxOutputTokens
            && (!profile.limits || estimatedWindowTokens <= profile.limits.tpm)
          : estimatedWindowTokens <= maxWindowTokens && prepared.maxOutputTokens <= profile.maxOutputTokens;
        if (fitsEmptyWindow) {
          preparedCandidates.push({ route, prepared, estimatedWindowTokens, maxWindowTokens });
        }
      } catch {
        // Payload fails byte/schema bounds for this candidate; try others before reporting REQUEST_TOO_LARGE.
      }
    }

    if (preparedCandidates.length === 0) {
      return {
        kind: 'REQUEST_TOO_LARGE',
        maxFitTokens: maxEmptyWindowTokens || 8_000,
        reason: 'REQUEST_TOO_LARGE',
      };
    }

    const actorHash = createHash('sha256').update(persistedOwner.ownerId).digest('hex');
    const requestDeadlineAt = Math.min(
      Date.parse(request.deadlineAt),
      devSession?.definition.expiresAt ? devSession.expiresAt : Number.MAX_SAFE_INTEGER,
    );
    if (!Number.isFinite(requestDeadlineAt) || requestDeadlineAt <= nowMs + 3_000) {
      return { kind: 'FAILED', reason: 'EXPIRED' };
    }

    const waitCandidates: Array<{ retryAtMs: number; dimension: string }> = [];
    let parentRow: any;
    let attemptIdx = 0;
    let retryOnlyProvider: string | undefined;

    for (const candidate of preparedCandidates) {
      if (retryOnlyProvider && candidate.route.provider !== retryOnlyProvider) break;
      if (signal?.aborted || this.now() + 3_000 >= requestDeadlineAt) break;
      const { route, prepared, estimatedWindowTokens } = candidate;
      const profile = route.profile;
      if (route.capacityState === 'UNAVAILABLE') continue;

      if (profile.provider === 'groq') {
        const maxTpm = profile.limits?.tpm ?? 8_000;
        const interactiveHeadroom = Math.min(options?.interactiveReserveTokens ?? 0, Math.max(0, maxTpm - estimatedWindowTokens));
        const groqCap = await this.inspectGroqCapacity(
          this.prisma,
          profile,
          this.groqAccountPool(profile),
          estimatedWindowTokens + interactiveHeadroom,
        );
        if (!groqCap.ok) {
          if (groqCap.kind === 'WAIT_CAPACITY') {
            waitCandidates.push({ retryAtMs: groqCap.retryAtMs, dimension: `GROQ_${groqCap.dimension}` });
          } else if (groqCap.kind === 'REQUEST_TOO_LARGE') {
            // Only interactive headroom pushed it over; still wait if empty window fits.
            if (estimatedWindowTokens <= (profile.limits?.tpm ?? 8_000)) {
              waitCandidates.push({ retryAtMs: this.now() + 30_000, dimension: 'GROQ_INTERACTIVE_HEADROOM' });
            }
          }
          continue;
        }
      } else if (route.capacityState === 'WAIT_CAPACITY') {
        waitCandidates.push({
          retryAtMs: route.retryAtMs ?? (this.now() + 30_000),
          dimension: route.waitDimension ? `${route.provider.toUpperCase()}_${route.waitDimension}` : `${route.provider.toUpperCase()}_CAPACITY`,
        });
        continue;
      }

      const attemptRequestId = attemptIdx === 0
        ? request.requestId
        : capabilityRequestId(`nexedu.research-v2.route-try.v1\0${request.requestId}\0${attemptIdx}\0${profile.provider}\0${profile.projectId ?? ''}`);
      attemptIdx += 1;
      const attemptRequest = attemptRequestId === request.requestId ? request : { ...request, requestId: attemptRequestId };
      const created = await this.createRequest(
        callerService,
        attemptRequest,
        payloadHash,
        profile,
        authority,
        new Date(this.now()),
        actorHash,
        [],
        undefined,
        undefined,
        undefined,
        parentRow ? { parentId: parentRow.id, rootRequestId: request.requestId, allowUncertainBackup: false } : undefined,
        undefined,
        route.provider === 'vibi' ? vibiAuth : undefined,
      );
      if (!created.created) {
        return { kind: 'BLOCKED_UNKNOWN', requestId: attemptRequestId, reason: 'DUPLICATE_DISPATCH_CONFLICT' };
      }
      parentRow = created.request;
      const callDeadline = Math.min(requestDeadlineAt, this.now() + profile.timeoutMs);
      const view = await this.dispatch(created.request, attemptRequest, profile, prepared, authority, callDeadline, signal, researchFence);
      if (view.status === 'SETTLED') {
        const stored = parseStoredResult((await this.findRequest(callerService, attemptRequestId))?.result);
        return {
          kind: 'SETTLED',
          view: { ...view, requestId: request.requestId },
          provider: route.provider,
          model: profile.model ?? '',
          ...(stored.usage && (stored.usage.cachedTokens !== undefined || stored.usage.reasoningTokens !== undefined)
            ? {
                tokenDetails: {
                  ...(stored.usage.cachedTokens !== undefined ? { cachedTokens: stored.usage.cachedTokens } : {}),
                  ...(stored.usage.reasoningTokens !== undefined ? { reasoningTokens: stored.usage.reasoningTokens } : {}),
                },
              }
            : {}),
        };
      }

      const proj = await this.getUsageProjection(callerService, attemptRequestId).catch(() => undefined);
      const attemptRows = await this.prisma.aiProviderAttempt.findMany({
        where: { requestRowId: created.request.id },
        orderBy: { attemptNumber: 'desc' },
        select: { phase: true, dispatchState: true, outcome: true },
      });
      const latestAttempt = attemptRows[0];
      if (latestAttempt?.outcome?.includes('TPM_REQUEST_TOO_LARGE') || view.reason === 'POLICY_DENIED' && latestAttempt?.outcome?.includes('413')) {
        return { kind: 'REQUEST_TOO_LARGE', maxFitTokens: candidate.maxWindowTokens, reason: 'TPM_REQUEST_TOO_LARGE' };
      }
      if (view.status === 'FAILED' && view.reason === 'PROVIDER_RESPONSE_INVALID'
        && latestAttempt?.phase === 'GENERATE' && latestAttempt.dispatchState === 'SETTLED'
        && proj?.dispatchCertainty === 'SENT') {
        return { kind: 'FAILED', reason: view.reason };
      }
      const generateNotSent = proj?.generateDispatchState === 'NOT_SENT';
      const definitive429 = proj?.providerFailure?.providerStatus === 429 && proj.dispatchCertainty !== 'UNKNOWN';
      if (
        view.status === 'UNKNOWN' || proj?.dispatchCertainty === 'UNKNOWN' ||
        (!generateNotSent && !definitive429)
      ) {
        return { kind: 'BLOCKED_UNKNOWN', requestId: attemptRequestId, reason: 'PROVIDER_OUTCOME_UNCERTAIN' };
      }
      const isProviderTransient = proj?.providerFailure?.errorOrigin === 'PROVIDER'
        || proj?.providerFailure?.errorOrigin === 'NETWORK'
        || Boolean(latestAttempt?.outcome?.includes('TRANSIENT_SERVER_ERROR'));
      if (definitive429 || view.reason === 'QUOTA_EXCEEDED' || (view.reason === 'UNAVAILABLE' && isProviderTransient)) {
        if (definitive429) retryOnlyProvider = route.provider;
        waitCandidates.push({
          retryAtMs: this.now() + (profile.provider === 'groq' ? 61_000 : 35_000),
          dimension: profile.provider === 'groq' ? 'GROQ_RATE_LIMIT' : `${route.provider.toUpperCase()}_TRANSIENT`,
        });
        continue;
      }
      return { kind: 'FAILED', reason: view.reason ?? 'UNAVAILABLE' };
    }

    if (waitCandidates.length > 0) {
      waitCandidates.sort((a, b) => a.retryAtMs - b.retryAtMs);
      const earliest = waitCandidates[0]!;
      return {
        kind: 'WAIT_CAPACITY',
        retryAtMs: Math.max(this.now() + 1_000, earliest.retryAtMs),
        dimension: earliest.dimension,
        intentConsumed: attemptIdx > 0,
      };
    }

    return { kind: 'FAILED', reason: 'UNAVAILABLE' };
  }

  private async assertDemoDispatchBudget(tx: Prisma.TransactionClient, grant: ResearchDemoGrant,
    request: { id: string; capability: string }, attemptId: string, resource: NonNullable<AiCapabilityRequest['resource']>,
    isModelFallback = false): Promise<void> {
    const definition = grant.definition;
    const task = await tx.researchTask.findUnique({ where: { ownerId_requestId: {
      ownerId: definition.actorId, requestId: definition.researchRequestId,
    } }, select: { id: true } });
    const turn = await tx.learningCompanionTurn.findUnique({ where: { ownerId_requestId: {
      ownerId: definition.actorId, requestId: definition.followUpRequestId,
    } }, select: { id: true } });
    if (!task || (resource.kind === 'RESEARCH_TASK' ? task.id : turn?.id) !== resource.id) throw new AiCapabilityError('FORBIDDEN');
    const refs = [safeResourceRef({ kind: 'RESEARCH_TASK', id: task.id })!];
    if (turn) refs.push(safeResourceRef({ kind: 'COMPANION_TURN', id: turn.id })!);
    const rows = await tx.aiProviderRequest.findMany({ where: { callerService: 'ai-service',
      OR: refs.flatMap(ref => [{ ownerResourceRef: ref }, { ownerResourceRef: { startsWith: `${ref}:` } }]) },
      select: { id: true, status: true, capability: true, routingSnapshot: true, attempts: { select: { id: true, phase: true, dispatchState: true,
        outcome: true, reservedInputTokens: true, reservedOutputTokens: true, observedInputTokens: true, observedOutputTokens: true, deadlineAt: true } } } });
    const current = rows.find(row => row.id === request.id)?.attempts.find(attempt => attempt.id === attemptId);
    if (!current || current.dispatchState !== 'RESERVED' || current.deadlineAt.getTime() <= this.now()
      || this.now() >= grant.expiresAt) throw new AiCapabilityError('FORBIDDEN');
    const usage = { research: { calls: 0, inputTokens: 0, outputTokens: 0 },
      companion: { calls: 0, inputTokens: 0, outputTokens: 0 } };
    const grantHash = serviceBodyHash(definition);
    for (const row of rows) {
      if (!isRecord(row.routingSnapshot) || row.routingSnapshot.researchDemoGrantHash !== grantHash) {
        throw new AiCapabilityError('FORBIDDEN');
      }
      const supersededPrimaryRow = isModelFallback
        && row.id !== request.id
        && row.capability === request.capability
        && ['UNKNOWN', 'FAILED'].includes(row.status)
        && row.attempts.some((entry) => entry.dispatchState === 'UNKNOWN' && isDefinitiveSentUpstreamFailureOutcome(entry.outcome))
        && row.attempts.every((entry) =>
          entry.dispatchState === 'SETTLED'
          || entry.dispatchState === 'NOT_SENT'
          || (entry.dispatchState === 'UNKNOWN' && isDefinitiveSentUpstreamFailureOutcome(entry.outcome)));
      const safeTerminalPriorResearchRow = row.id !== request.id
        && row.capability === 'research-text'
        && ['UNKNOWN', 'FAILED'].includes(row.status)
        && row.attempts.every((entry) =>
          entry.dispatchState === 'SETTLED'
          || entry.dispatchState === 'NOT_SENT'
          || (entry.dispatchState === 'UNKNOWN' && isDefinitiveSentHttpFailureOutcome(entry.outcome)));
      if (row.id !== request.id && ['RUNNING', 'UNKNOWN', 'FAILED'].includes(row.status)
        && !supersededPrimaryRow && !safeTerminalPriorResearchRow) {
        throw new AiCapabilityError('QUOTA_EXCEEDED');
      }
      const lane = row.capability === 'research-text' ? usage.research : usage.companion;
      for (const entry of row.attempts) {
        const countDefinitiveSentUnknown = (supersededPrimaryRow || safeTerminalPriorResearchRow)
          && entry.dispatchState === 'UNKNOWN'
          && isDefinitiveSentHttpFailureOutcome(entry.outcome);
        if (entry.dispatchState === 'DISPATCHING' || (entry.dispatchState === 'UNKNOWN' && !countDefinitiveSentUnknown)) {
          throw new AiCapabilityError('QUOTA_EXCEEDED');
        }
        if (entry.id !== attemptId && entry.dispatchState !== 'SETTLED' && !countDefinitiveSentUnknown) continue;
        if (row.id === request.id && entry.id !== attemptId && entry.phase === current.phase) {
          throw new AiCapabilityError('QUOTA_EXCEEDED');
        }
        lane.calls++;
        if (entry.phase === 'GENERATE') {
          const input = entry.observedInputTokens ?? entry.reservedInputTokens;
          const output = entry.observedOutputTokens ?? (countDefinitiveSentUnknown ? 0 : entry.reservedOutputTokens);
          if (input === null || output === null) throw new AiCapabilityError('QUOTA_EXCEEDED');
          lane.inputTokens += input;
          lane.outputTokens += output;
        }
      }
    }
    if (!withinDemoBudget(grant, usage)) throw new AiCapabilityError('QUOTA_EXCEEDED');
  }

  private async maybeRecordStudyCapture(
    row: any,
    request: AiCapabilityRequest,
    profile: ProviderProfile,
    prepared: PreparedProviderRequest,
    attempt: {
      attemptId: string;
      providerPhase: 'COUNT_TOKENS' | 'GENERATE';
      countAttemptId?: string;
      responseHash?: string;
      providerUsage?: ProviderUsage;
      status: 'SETTLED' | 'FAILED' | 'UNKNOWN';
      terminalReason?: string;
      extracted?: ExtractedProviderResult;
    },
    researchFence?: { taskId: string; workflowEpoch: number; leaseToken: number; inferenceWorkflowEpoch?: number },
  ): Promise<void> {
    if (!prepared.studyMeta || !researchFence || !resolveAuthorizedCaptureDir()) return;
    const snap = isRecord(row.routingSnapshot) ? row.routingSnapshot : {};
    const grantHash = typeof snap.researchStudyGrantHash === 'string' ? snap.researchStudyGrantHash : undefined;
    const caseId = typeof snap.researchStudyCaseId === 'string' ? snap.researchStudyCaseId : undefined;
    const researchRequestId = typeof snap.researchStudyResearchRequestId === 'string' ? snap.researchStudyResearchRequestId : undefined;
    const researchInputHash = typeof snap.researchStudyResearchInputHash === 'string' ? snap.researchStudyResearchInputHash : undefined;
    const captureExpiresAt = typeof snap.researchStudyCaptureExpiresAt === 'string' ? snap.researchStudyCaptureExpiresAt : undefined;
    if (!grantHash || !caseId || !researchRequestId || !researchInputHash || !captureExpiresAt) return;
    const { attemptId, providerPhase, status, terminalReason, extracted } = attempt;
    const packet = status === 'SETTLED' ? prepared.studyMeta.packet : undefined;
    const parsedDraft = extracted && researchResultV1Schema.safeParse(extracted.result.result);
    const rawDraft = parsedDraft?.success ? parsedDraft.data : undefined;
    const preValidateDraftHash = rawDraft ? canonicalHash(rawDraft) : undefined;
    const assessment = extracted?.studyAssessment;
    const studyError = extracted?.studyAssessmentError;
    const actorAlias = createHash('sha256').update(request.provenance.actorId ?? 'study-actor').digest('hex').slice(0, 16);
    const projectAlias = createHash('sha256').update(profile.projectId ?? 'unknown-project').digest('hex').slice(0, 16);
    const profileAlias = `${profile.model ?? 'unknown'}:${profile.profileVersion}`;
    const replayable = computeCaptureReplayable({
      status,
      phase: 'SYNTH',
      providerPhase,
      armVariant: prepared.studyMeta.armVariant,
      packet,
      packetHash: prepared.studyMeta.packetHash,
      preValidateDraft: rawDraft,
      preValidateDraftHash,
      assessment,
      studyError,
      attemptId,
    });
    try {
      await writeResearchStudyCapture({
        version: 1,
        caseId,
        runId: researchFence.taskId,
        armVariant: prepared.studyMeta.armVariant,
        grantHash,
        actorAlias,
        taskWorkflowEpoch: researchFence.workflowEpoch,
        inferenceWorkflowEpoch: researchFence.inferenceWorkflowEpoch ?? 1,
        requestId: request.requestId,
        researchRequestId,
        researchInputHash,
        attemptId,
        providerPhase,
        countAttemptId: attempt.countAttemptId,
        responseHash: attempt.responseHash,
        providerUsage: extracted?.usage ?? attempt.providerUsage,
        captureExpiresAt,
        phase: 'SYNTH',
        sourcePolicyVersion: PUBLISHER_INDEX_POLICY_VERSION,
        projectAlias,
        profileAlias,
        status,
        schemaHash: prepared.studyMeta.schemaHash,
        promptHash: prepared.studyMeta.promptHash,
        ...(packet ? { packet, packetHash: prepared.studyMeta.packetHash } : { packetOmittedReason: 'PROVIDER_NOT_SETTLED' }),
        countPreparedHash: prepared.studyMeta.countBodyHash,
        countPreparedBytes: prepared.studyMeta.countBodyBytes,
        generatePreparedHash: prepared.studyMeta.preparedBodyHash,
        generatePreparedBytes: prepared.studyMeta.preparedBodyBytes,
        ...(rawDraft ? { preValidateDraft: rawDraft, preValidateDraftHash } : {}),
        ...(terminalReason ? { terminalReason } : {}),
        ...(assessment ? { assessment, assessmentHash: canonicalHash(assessment) } : {}),
        ...(extracted?.studyProposedOptionId ? { proposedOptionId: extracted.studyProposedOptionId } : {}),
        ...(studyError ? { studyError } : {}),
        replayable,
        capturedAt: new Date(this.now()).toISOString(),
      });
    } catch {
      // Sink errors never mutate provider accounting or request status.
    }
  }

  private async assertStudyDispatchBudget(
    tx: Prisma.TransactionClient,
    grant: ResearchStudyGrant,
    grantHash: string,
    studyCase: ResearchStudyCase,
    request: { id: string; capability: string },
    attemptId: string,
    resource: NonNullable<AiCapabilityRequest['resource']>,
    preparedMaxOutputTokens?: number,
  ): Promise<void> {
    if (resource.kind !== 'RESEARCH_TASK') throw new AiCapabilityError('FORBIDDEN');
    const task = await tx.researchTask.findUnique({
      where: { ownerId_requestId: { ownerId: grant.definition.actorId, requestId: studyCase.researchRequestId } },
      select: { id: true, status: true },
    });
    if (!task || task.id !== resource.id) throw new AiCapabilityError('FORBIDDEN');

    const caseTasks = await tx.researchTask.findMany({
      where: {
        ownerId: grant.definition.actorId,
        requestId: { in: grant.definition.cases.map(({ researchRequestId }) => researchRequestId) },
      },
      select: { id: true },
    });
    if (!Array.isArray(caseTasks)) throw new AiCapabilityError('QUOTA_EXCEEDED');
    const caseResourceRefs = caseTasks.map(({ id }) => safeResourceRef({ kind: 'RESEARCH_TASK', id })!);
    const rows = await tx.aiProviderRequest.findMany({
      where: {
        callerService: 'ai-service',
        capability: 'research-text',
        OR: caseResourceRefs.map((ref) => ({ ownerResourceRef: { startsWith: `${ref}:` } })),
      },
      select: {
        id: true,
        requestId: true,
        status: true,
        routingSnapshot: true,
        attempts: {
          select: {
            id: true,
            phase: true,
            dispatchState: true,
            reservedInputTokens: true,
            reservedOutputTokens: true,
            observedInputTokens: true,
            observedOutputTokens: true,
            deadlineAt: true,
          },
        },
      },
    });
    const boundRows = rows.filter(
      (r) => isRecord(r.routingSnapshot) && r.routingSnapshot.researchStudyGrantHash === grantHash,
    );
    const currentRow = boundRows.find((r) => r.id === request.id);
    const current = currentRow?.attempts.find((a) => a.id === attemptId);
    if (!current || current.dispatchState !== 'RESERVED' || current.deadlineAt.getTime() <= this.now() || this.now() >= grant.expiresAt) {
      throw new AiCapabilityError('FORBIDDEN');
    }

    const aggregate = { calls: 0, inputTokens: 0, outputTokens: 0 };
    const perCase = { calls: 0, inputTokens: 0, outputTokens: 0 };
    for (const r of boundRows) {
      if (r.id !== request.id && ['RUNNING', 'UNKNOWN', 'FAILED'].includes(r.status)) {
        throw new AiCapabilityError('QUOTA_EXCEEDED');
      }
      const isCurrentCase = isRecord(r.routingSnapshot) && r.routingSnapshot.researchStudyCaseId === studyCase.caseId;
      for (const a of r.attempts) {
        if (a.dispatchState === 'DISPATCHING' || a.dispatchState === 'UNKNOWN') {
          throw new AiCapabilityError('QUOTA_EXCEEDED');
        }
        if (a.id !== attemptId && a.dispatchState !== 'SETTLED') continue;
        if (r.id === request.id && a.id !== attemptId && a.phase === current.phase) {
          throw new AiCapabilityError('QUOTA_EXCEEDED');
        }
        aggregate.calls += 1;
        if (isCurrentCase) perCase.calls += 1;
        if (a.phase === 'GENERATE') {
          const input = a.observedInputTokens ?? a.reservedInputTokens;
          const output = a.observedOutputTokens ?? (a.id === attemptId ? (preparedMaxOutputTokens ?? a.reservedOutputTokens) : a.reservedOutputTokens);
          if (input === null || output === null) throw new AiCapabilityError('QUOTA_EXCEEDED');
          aggregate.inputTokens += input;
          aggregate.outputTokens += output;
          if (isCurrentCase) {
            perCase.inputTokens += input;
            perCase.outputTokens += output;
          }
        }
      }
    }

    const pCaps = grant.definition.perCaseCaps;
    const aCaps = grant.definition.aggregateCaps;
    if (
      perCase.calls > pCaps.calls ||
      perCase.inputTokens > pCaps.inputTokens ||
      perCase.outputTokens > pCaps.outputTokens ||
      aggregate.calls > aCaps.calls ||
      aggregate.inputTokens > aCaps.inputTokens ||
      aggregate.outputTokens > aCaps.outputTokens
    ) {
      throw new AiCapabilityError('QUOTA_EXCEEDED');
    }
  }

  private async assertResearchDispatchBudget(tx: Prisma.TransactionClient,
    task: { ownerId: string; sourcePolicyVersion: string; workflowEpoch: number; deadlineAt: Date; usageJournal: unknown },
    requestRow: { id: string; callerService: string; requestId: string; capability: string; inputHash: string;
      ownerResourceRef: string | null; provider: string | null; deadlineAt: Date; routingSnapshot?: unknown },
    currentAttempt: { id: string; requestRowId: string; phase: string; dispatchState: string },
    fence: { taskId: string; workflowEpoch: number; leaseToken: number; inferenceWorkflowEpoch?: number },
    request: AiCapabilityRequest, preparedMaxOutputTokens?: number): Promise<void> {
    const rawJournal = isRecord(task.usageJournal) ? task.usageJournal : undefined;
    const parsedJournal = researchExecutionJournalV1Schema.safeParse(rawJournal);
    const inferenceEpoch = fence.inferenceWorkflowEpoch;
    const intents = parsedJournal.success ? Object.values(parsedJournal.data.stepIntents) : [];
    const linkedRequestId = (row: { requestId: string; routingSnapshot?: unknown }) => {
      const snapshot = isRecord(row.routingSnapshot) ? row.routingSnapshot : undefined;
      return typeof snapshot?.fallbackRootRequestId === 'string' ? snapshot.fallbackRootRequestId : row.requestId;
    };
    const currentIntent = intents.find(intent => intent.requestId === linkedRequestId(requestRow));
    if (!parsedJournal.success || parsedJournal.data.engine !== 'LANGGRAPH_V1'
      || typeof rawJournal?.activeInferenceEpoch !== 'number' || !Number.isSafeInteger(rawJournal.activeInferenceEpoch)
      || inferenceEpoch === undefined || parsedJournal.data.activeInferenceEpoch !== inferenceEpoch
      || rawJournal.taskWorkflowEpoch !== fence.workflowEpoch
      || parsedJournal.data.taskWorkflowEpoch !== fence.workflowEpoch || task.workflowEpoch !== fence.workflowEpoch
      || requestRow.callerService !== 'ai-service' || requestRow.requestId !== request.requestId
      || requestRow.capability !== 'research-text' || request.resource?.id !== fence.taskId
      || request.provenance.taskId !== fence.taskId || request.provenance.actorId !== task.ownerId
      || requestRow.inputHash !== requestPayloadHash(request) || currentIntent?.inputHash !== request.inputHash
      || requestRow.ownerResourceRef !== safeResourceRef(request.resource, createHash('sha256').update(task.ownerId).digest('hex'))
      || !(requestRow.deadlineAt instanceof Date)
      || requestRow.deadlineAt.getTime() !== Date.parse(request.deadlineAt)
      || requestRow.deadlineAt.getTime() > task.deadlineAt.getTime()
      || task.sourcePolicyVersion === undefined) {
      throw new AiCapabilityError('UNAVAILABLE');
    }

    const schemaPhase = request.inputSchema === 'research.plan.v2' ? 'PLAN'
      : request.inputSchema === 'research.next-action.v1' ? 'DECIDE'
        : request.inputSchema === 'research.synthesize.v1' ? 'SYNTH' : undefined;
    const expectedCursor = schemaPhase === 'PLAN' ? 'PLAN'
      : schemaPhase === 'DECIDE' ? 'DECIDE'
        : schemaPhase === 'SYNTH' ? 'SYNTHESIZE' : undefined;
    const providerKind = requestRow.provider === 'gemini' || requestRow.provider === 'deepseek' ? 'PRIMARY'
      : requestRow.provider === 'openrouter' || requestRow.provider === 'groq' ? 'BACKUP' : undefined;
    const currentOutputLimit = schemaPhase === 'PLAN' ? RESEARCH_GRAPH_BOUNDS.planOutputTokens
      : schemaPhase === 'DECIDE' ? RESEARCH_GRAPH_BOUNDS.decideOutputTokens
        : schemaPhase === 'SYNTH' ? (providerKind === 'BACKUP' ? 3_000 : RESEARCH_GRAPH_BOUNDS.synthOutputTokens) : 0;
    if (!currentIntent || !schemaPhase || rawJournal.cursor !== expectedCursor || parsedJournal.data.cursor !== expectedCursor
      || rawJournal.logicalStepOrdinal !== currentIntent.stepOrdinal
      || currentIntent.stepOrdinal !== parsedJournal.data.logicalStepOrdinal
      || currentIntent.effectiveDeadlineAt !== requestRow.deadlineAt.toISOString()
      || currentIntent.phase !== schemaPhase || currentIntent.providerKind !== providerKind
      || currentIntent.taskWorkflowEpoch !== fence.workflowEpoch || currentIntent.inferenceWorkflowEpoch !== inferenceEpoch
      || currentIntent.resourceRevision !== request.resource?.revision
      || currentIntent.sourcePolicyVersion !== task.sourcePolicyVersion
      || (requestRow.provider === 'gemini' || requestRow.provider === 'deepseek') && inferenceEpoch !== 1
      || providerKind === 'BACKUP' && inferenceEpoch !== 2
      || !preparedMaxOutputTokens || preparedMaxOutputTokens > currentOutputLimit
      || currentAttempt.phase !== 'COUNT_TOKENS' && currentAttempt.phase !== 'GENERATE') {
      throw new AiCapabilityError('UNAVAILABLE');
    }

    const resourcePrefix = `${safeResourceRef({ kind: 'RESEARCH_TASK', id: fence.taskId })}:`;
    const attemptRows = await tx.aiProviderAttempt.findMany({ where: { request: { callerService: 'ai-service',
      capability: 'research-text', ownerResourceRef: { startsWith: resourcePrefix } } },
      select: { id: true, requestRowId: true, phase: true, dispatchState: true, outcome: true, reservedInputTokens: true,
        observedInputTokens: true, reservedOutputTokens: true, observedOutputTokens: true,
        request: { select: { requestId: true, provider: true, ownerResourceRef: true, deadlineAt: true, inputHash: true, routingSnapshot: true } } } });
    if (!Array.isArray(attemptRows)) throw new AiCapabilityError('UNAVAILABLE');
    const currentLedgerAttempt = attemptRows.find((candidate) => candidate.id === currentAttempt.id
      && candidate.requestRowId === currentAttempt.requestRowId && candidate.dispatchState === 'RESERVED');
    if (!currentLedgerAttempt || currentLedgerAttempt.requestRowId !== requestRow.id) throw new AiCapabilityError('UNAVAILABLE');

    const byRequest = new Map<string, Array<(typeof attemptRows)[number]>>();
    const intentByRequestId = new Map(intents.map((intent) => [intent.requestId, intent]));
    const turnsByEpoch = new Map<string, Set<string>>();
    const activeStates = new Set(['RESERVED', 'DISPATCHING', 'SETTLED', 'UNKNOWN']);
    let physicalCalls = 0;
    let inputTokens = 0;
    let outputTokens = 0;
    let hasSupersededPrimaryFailure = false;
    for (const ledgerAttempt of attemptRows) {
      if (!activeStates.has(ledgerAttempt.dispatchState)) continue;
      if (ledgerAttempt.phase !== 'COUNT_TOKENS' && ledgerAttempt.phase !== 'GENERATE') continue;
      const ledgerRequest = ledgerAttempt.request;
      const stepIntent = ledgerRequest && intentByRequestId.get(linkedRequestId(ledgerRequest));
      if (!stepIntent || (stepIntent.providerKind === 'PRIMARY'
          ? ledgerRequest.provider !== 'gemini' && ledgerRequest.provider !== 'deepseek'
        : ledgerRequest.provider !== 'openrouter' && ledgerRequest.provider !== 'groq')
        || ledgerRequest.ownerResourceRef !== safeResourceRef({ kind: 'RESEARCH_TASK', id: fence.taskId,
          revision: stepIntent.resourceRevision }, createHash('sha256').update(task.ownerId).digest('hex'))
        || !(ledgerRequest.deadlineAt instanceof Date)
        || ledgerRequest.deadlineAt.getTime() !== Date.parse(stepIntent.effectiveDeadlineAt)
        || ledgerRequest.deadlineAt > task.deadlineAt
        || !/^[a-f0-9]{64}$/u.test(ledgerRequest.inputHash ?? '')
        || !/^[a-f0-9]{64}$/u.test(stepIntent.inputHash)) throw new AiCapabilityError('UNAVAILABLE');
      physicalCalls += 1;
      const turnScope = `${stepIntent.taskWorkflowEpoch}:${stepIntent.inferenceWorkflowEpoch}`;
      const turnKey = `${stepIntent.phase}:${stepIntent.stepOrdinal}:${stepIntent.providerKind}`;
      const turns = turnsByEpoch.get(turnScope) ?? new Set<string>();
      turns.add(turnKey);
      turnsByEpoch.set(turnScope, turns);
      const requestAttempts = byRequest.get(ledgerAttempt.requestRowId) ?? [];
      requestAttempts.push(ledgerAttempt);
      byRequest.set(ledgerAttempt.requestRowId, requestAttempts);
      if (ledgerAttempt.phase === 'GENERATE') {
        const reservedInput = ledgerAttempt.reservedInputTokens;
        const observedInput = ledgerAttempt.observedInputTokens;
        const reservedOutput = ledgerAttempt.reservedOutputTokens;
        const observedOutput = ledgerAttempt.observedOutputTokens;
        const phaseOutputLimit = stepIntent.phase === 'PLAN' ? RESEARCH_GRAPH_BOUNDS.planOutputTokens
          : stepIntent.phase === 'DECIDE' ? RESEARCH_GRAPH_BOUNDS.decideOutputTokens : RESEARCH_GRAPH_BOUNDS.synthOutputTokens;
        if (typeof reservedInput !== 'number' || !Number.isSafeInteger(reservedInput) || reservedInput < 0
          || typeof reservedOutput !== 'number' || !Number.isSafeInteger(reservedOutput)
          || reservedOutput < 0 || reservedOutput > phaseOutputLimit
          || observedInput !== null && observedInput !== undefined && (!Number.isSafeInteger(observedInput) || observedInput < 0)
          || observedOutput !== null && observedOutput !== undefined && (!Number.isSafeInteger(observedOutput) || observedOutput < 0)
          || ledgerAttempt.dispatchState === 'SETTLED' && (observedInput === null || observedInput === undefined
            || observedOutput === null || observedOutput === undefined)) throw new AiCapabilityError('UNAVAILABLE');
        const definitiveSentError = ledgerAttempt.dispatchState === 'UNKNOWN'
          && Boolean(request.options?.preferredModel)
          && isDefinitiveSentUpstreamFailureOutcome((ledgerAttempt as { outcome?: string | null }).outcome);
        if (definitiveSentError) hasSupersededPrimaryFailure = true;
        inputTokens += ledgerAttempt.dispatchState === 'SETTLED' ? observedInput ?? 0
          : Math.max(reservedInput, observedInput ?? 0);
        outputTokens += ledgerAttempt.dispatchState === 'SETTLED' ? observedOutput ?? 0
          : definitiveSentError ? 0 : Math.max(reservedOutput, observedOutput ?? 0);
      }
    }

    const currentAttempts = byRequest.get(requestRow.id) ?? [];
    if (!currentAttempts.some((candidate) => candidate.id === currentAttempt.id)) throw new AiCapabilityError('UNAVAILABLE');
    if (currentAttempt.phase === 'COUNT_TOKENS'
      && !currentAttempts.some((candidate) => candidate.phase === 'GENERATE')) {
      physicalCalls += 1;
      outputTokens += preparedMaxOutputTokens;
    }

    const currentTurnScope = `${currentIntent.taskWorkflowEpoch}:${currentIntent.inferenceWorkflowEpoch}`;
    const currentTurns = turnsByEpoch.get(currentTurnScope)?.size ?? 0;
    const suffixTurns = schemaPhase === 'PLAN'
      ? (hasSupersededPrimaryFailure && request.options?.preferredModel ? 1 : 2)
      : schemaPhase === 'DECIDE' ? 1 : 0;
    const callsPerTurn = providerKind === 'PRIMARY' ? 2 : 1;
    const suffixPhysicalCalls = suffixTurns * callsPerTurn;
    const suffixOutputTokens = providerKind === 'BACKUP'
      ? (schemaPhase === 'PLAN'
          ? RESEARCH_GRAPH_BOUNDS.decideOutputTokens + 2_500
          : schemaPhase === 'DECIDE'
            ? 2_500
            : 0)
      : (schemaPhase === 'PLAN'
          ? RESEARCH_GRAPH_BOUNDS.decideOutputTokens + RESEARCH_GRAPH_BOUNDS.synthOutputTokens
          : schemaPhase === 'DECIDE'
            ? RESEARCH_GRAPH_BOUNDS.synthOutputTokens
            : 0);
    if ([...turnsByEpoch.values()].some((turns) => turns.size > RESEARCH_GRAPH_BOUNDS.maxModelTurnsPerEpoch)
      || currentTurns + suffixTurns > RESEARCH_GRAPH_BOUNDS.maxModelTurnsPerEpoch
      || physicalCalls + suffixPhysicalCalls > RESEARCH_GRAPH_BOUNDS.maxPhysicalCalls
      || inputTokens > RESEARCH_GRAPH_BOUNDS.maxInputTokens
      || outputTokens + suffixOutputTokens > RESEARCH_GRAPH_BOUNDS.maxOutputTokens) {
      throw new AiCapabilityError('UNAVAILABLE');
    }
  }

  private isResearchQualityDispatchPayloadBound(
    request: AiCapabilityRequest,
    journal: z.infer<typeof researchExecutionJournalV2Schema>,
    allowedPublisherKeys?: readonly string[],
  ): boolean {
    try {
      const input = isRecord(request.input) ? request.input : undefined;
      const brief = journal.quality?.brief;
      if (!input || !brief || input.qualityVersion !== 1 || !Array.isArray(input.artifacts) || input.artifacts.length !== 0
        || input.contentVersion !== journal.quality?.contentVersion
        || serviceBodyHash(input.brief) !== serviceBodyHash(brief)) return false;
      const parsedContext = researchGoalContextPacketV1Schema.safeParse(input.goalContext);
      if (!parsedContext.success || serviceBodyHash(parsedContext.data.brief) !== serviceBodyHash(brief)) return false;
      const latestDraft = [...(journal.quality?.drafts ?? [])].reverse().sort((left, right) => right.score - left.score)[0];
      if (input.draft !== undefined && (input.contentVersion === 1 || !latestDraft || serviceBodyHash(input.draft) !== latestDraft.hash)) return false;
      if (input.draftText !== undefined && (input.contentVersion !== 1 || !latestDraft?.reportText
        || serviceBodyHash(input.draftText) !== latestDraft.hash)) return false;
      if (input.review !== undefined && (!journal.quality?.review
        || serviceBodyHash(input.review) !== serviceBodyHash(journal.quality.review.result))) return false;

      const parsedDraft = input.draft === undefined ? undefined : researchReportDocumentV1Schema.safeParse(input.draft);
      if (parsedDraft && !parsedDraft.success) return false;
      const artifacts = Object.values(journal.artifacts);
      const expectedContext = selectResearchContextForGoals({
        brief,
        coverage: assessResearchGoalCoverage(brief, artifacts, journal.evidenceRefs, parsedDraft?.data),
        artifacts,
        evidence: journal.evidenceRefs,
        maxInputTokens: 32_000,
      });
      if (serviceBodyHash(parsedContext.data) !== serviceBodyHash(expectedContext)) return false;

      const refs = journal.evidenceRefs;
      const evidenceById = new Map(refs.map((evidence) => [evidence.evidenceId, evidence]));
      if (evidenceById.size !== refs.length) return false;
      const anchorEntries = parsedContext.data.goalPackets.flatMap((goal) => goal.anchors.map((anchor) => ({ goal, anchor })));
      const anchorsByEvidenceId = new Map<string, typeof anchorEntries>();
      for (const entry of anchorEntries) {
        const source = evidenceById.get(entry.anchor.evidenceId);
        if (!source || !source.excerpt || !source.excerpt.includes(entry.anchor.excerpt)
          || !isResearchEvidenceProviderExportable(source, this.now())
          || allowedPublisherKeys && !allowedPublisherKeys.includes(source.publisherKey)
          || entry.anchor.sourceKind !== source.sourceKind || entry.anchor.publisherKey !== source.publisherKey
          || entry.anchor.title !== source.title || entry.anchor.locator !== source.locator
          || entry.anchor.publishedAtOrVersion !== source.publishedAtOrVersion) return false;
        const entries = anchorsByEvidenceId.get(source.evidenceId) ?? [];
        entries.push(entry);
        anchorsByEvidenceId.set(source.evidenceId, entries);
      }

      if (parsedContext.data.goalPackets.length !== brief.goals.length) return false;
      const goalsById = new Map(brief.goals.map((goal) => [goal.goalId, goal]));
      const claimsById = new Map<string, string[]>();
      const seedsByHash = new Set<string>();
      for (const artifact of Object.values(journal.artifacts)) {
        for (const claim of artifact.claims) {
          const hashes = claimsById.get(claim.claimId) ?? [];
          hashes.push(serviceBodyHash(claim));
          claimsById.set(claim.claimId, hashes);
        }
        for (const seed of artifact.recommendationSeeds ?? []) seedsByHash.add(serviceBodyHash(seed));
      }
      for (const goalPacket of parsedContext.data.goalPackets) {
        const goal = goalsById.get(goalPacket.goalId);
        if (!goal || goal.question !== goalPacket.question || goal.priority !== goalPacket.priority
          || goalPacket.criteria.length !== goal.answerCriteria.length
          || goalPacket.criteria.some((criterion, index) => criterion.criterionId !== `${goal.goalId}:criterion-${index + 1}`
            || criterion.criterion !== goal.answerCriteria[index])) return false;
        if (goalPacket.analyzedAssertions.some((claim) => claim.questionId !== goalPacket.goalId
          || !claimsById.get(claim.claimId)?.includes(serviceBodyHash(claim)))
          || goalPacket.recommendationSeeds.some((seed) => seed.goalId !== goalPacket.goalId
            || !seedsByHash.has(serviceBodyHash(seed)))) return false;
      }

      const selected = researchEvidenceV1Schema.array().safeParse(input.selectedExcerpts);
      if (!selected.success || new Set(selected.data.map((item) => item.evidenceId)).size !== selected.data.length
        || selected.data.length !== anchorsByEvidenceId.size) return false;
      for (const item of selected.data) {
        const source = evidenceById.get(item.evidenceId);
        const anchors = anchorsByEvidenceId.get(item.evidenceId);
        if (!source || !anchors || !source.excerpt || !item.excerpt || !source.excerpt.includes(item.excerpt)
          || !isResearchEvidenceProviderExportable(source, this.now())
          || allowedPublisherKeys && !allowedPublisherKeys.includes(source.publisherKey)
          || !anchors.some(({ anchor }) => anchor.excerpt === item.excerpt)) return false;
        const { excerpt: _selectedExcerpt, ...selectedMetadata } = item;
        const { excerpt: _sourceExcerpt, ...sourceMetadata } = source;
        if (serviceBodyHash(selectedMetadata) !== serviceBodyHash(sourceMetadata)) return false;
      }
      return true;
    } catch {
      return false;
    }
  }

  private async assertResearchV2DispatchBudget(
    tx: Prisma.TransactionClient,
    task: { ownerId: string; sourcePolicyVersion: string; workflowEpoch: number; deadlineAt: Date; usageJournal: unknown },
    requestRow: { id: string; callerService: string; requestId: string; capability: string; inputHash: string;
      ownerResourceRef: string | null; provider: string | null; deadlineAt: Date; routingSnapshot?: unknown },
    currentAttempt: { id: string; requestRowId: string; phase: string; dispatchState: string },
    fence: { taskId: string; workflowEpoch: number; leaseToken: number },
    request: AiCapabilityRequest,
    preparedMaxOutputTokens?: number,
    vibiAuthorization?: VibiResearchTaskAuthorization,
    preparedInputTokens?: number,
    providerProfile?: ProviderProfile,
  ): Promise<void> {
    const parsedJournal = researchExecutionJournalV2Schema.safeParse(task.usageJournal);
    let bounds: ReturnType<typeof resolveResearchExecutionBounds> | undefined;
    if (parsedJournal.success) {
      try { bounds = resolveResearchExecutionBounds(parsedJournal.data); } catch (error) {
        if (!(error instanceof ResearchExecutionBoundsError)) throw error;
      }
    }
    const isQuality = parsedJournal.success && parsedJournal.data.qualityVersion === 1;
    const currentHardCaps = isQuality ? RESEARCH_QUALITY_BOUNDS_V3 : RESEARCH_GRAPH_V2_BOUNDS;
    const qualityBounds = isQuality ? bounds as ResearchQualityExecutionBounds : undefined;
    const linkedRequestId = (row: { requestId: string; routingSnapshot?: unknown }) => {
      const snapshot = isRecord(row.routingSnapshot) ? row.routingSnapshot : undefined;
      return typeof snapshot?.fallbackRootRequestId === 'string' ? snapshot.fallbackRootRequestId : row.requestId;
    };
    const rootRequestId = linkedRequestId(requestRow);
    const matchingStep = parsedJournal.success
      ? Object.values(parsedJournal.data.steps).find((step) => step.currentIntent?.requestId === rootRequestId)
      : undefined;
    const currentIntent = matchingStep?.currentIntent;
    const requestQualityVersion = isRecord(request.input) ? request.input.qualityVersion : undefined;
    const requestPhase = request.inputSchema === 'research.plan.v2' ? 'PLAN'
      : request.inputSchema === 'research.next-action.v1' ? 'DECIDE'
        : request.inputSchema === 'research.analyze.v2' ? 'ANALYZE' : 'SYNTH';
    const isReviewRequest = request.inputSchema === 'research.review.v1';
    const reviewStepId = currentIntent?.stepId;
    const refinementsUsed = parsedJournal.success ? parsedJournal.data.quality?.refinementsUsed ?? 0 : 0;
    const isApprovedReviewStep = reviewStepId === 'report-review' && refinementsUsed === 0
      || reviewStepId === 'report-review-1' && refinementsUsed >= 1
      || reviewStepId === 'report-review-2' && refinementsUsed >= 2;
    const qualityDrafts = parsedJournal.success ? parsedJournal.data.quality?.drafts ?? [] : [];
    const latestQualityDraft = qualityDrafts.reduce((best, draft) => !best || draft.score >= best.score ? draft : best,
      undefined as typeof qualityDrafts[number] | undefined);
    const requestDraft = isRecord(request.input) ? request.input.draftText ?? request.input.draft : undefined;
    let reviewDraftMatches = false;
    if (isReviewRequest && latestQualityDraft && requestDraft !== undefined) {
      try { reviewDraftMatches = serviceBodyHash(requestDraft) === latestQualityDraft.hash; } catch { /* reject malformed bindings below */ }
    }
    const persistedReview = parsedJournal.success ? parsedJournal.data.quality?.review : undefined;
    if (!parsedJournal.success || parsedJournal.data.engine !== 'LANGGRAPH_V2'
      || parsedJournal.data.taskWorkflowEpoch !== fence.workflowEpoch || task.workflowEpoch !== fence.workflowEpoch
      || requestRow.callerService !== 'ai-service' || requestRow.requestId !== request.requestId
      || requestRow.capability !== 'research-text' || request.resource?.id !== fence.taskId
      || request.provenance.taskId !== fence.taskId || request.provenance.actorId !== task.ownerId
      || requestRow.inputHash !== requestPayloadHash(request)
      || !bounds
      || !matchingStep || !currentIntent
      || currentIntent.phase !== requestPhase
      || (isReviewRequest && (!isApprovedReviewStep || !reviewDraftMatches))
      || parsedJournal.data.qualityVersion !== currentIntent.qualityVersion
      || currentIntent.qualityVersion !== requestQualityVersion
      || (requestQualityVersion !== 1 && isRecord(request.input) && request.input.brief !== undefined)
      || (isQuality && requestPhase === 'SYNTH'
        && !this.isResearchQualityDispatchPayloadBound(request, parsedJournal.data, vibiAuthorization?.allowedPublisherKeys))
      || ['SETTLED', 'BLOCKED_UNKNOWN'].includes(matchingStep.status)
      || currentIntent.inputHash !== request.inputHash
      || requestRow.ownerResourceRef !== safeResourceRef(request.resource, createHash('sha256').update(task.ownerId).digest('hex'))
      || !(requestRow.deadlineAt instanceof Date)
      || requestRow.deadlineAt.getTime() !== Date.parse(request.deadlineAt)
      || requestRow.deadlineAt.getTime() > task.deadlineAt.getTime()
      || currentIntent.effectiveDeadlineAt !== requestRow.deadlineAt.toISOString()
      || currentIntent.stepId !== matchingStep.stepId
      || currentIntent.resourceRevision !== request.resource?.revision
      || currentIntent.sourcePolicyVersion !== task.sourcePolicyVersion
      || !['gemini', 'groq', 'deepseek', ...((vibiAuthorization || (!process.env.NEXEDU_VIBI_RESEARCH_GRANT_JSON && !geminiRoutingEnabled())) ? ['vibi'] : [])].includes(requestRow.provider ?? '')
      || (currentIntent.providerPin && currentIntent.providerPin !== requestRow.provider)
      || !Number.isSafeInteger(preparedMaxOutputTokens) || preparedMaxOutputTokens! <= 0
      || (preparedInputTokens !== undefined && (!Number.isSafeInteger(preparedInputTokens) || preparedInputTokens < 0))
      || (currentAttempt.phase === 'GENERATE' && preparedInputTokens === undefined)
      || !providerProfile || providerProfile.provider !== requestRow.provider
      || (currentAttempt.phase !== 'COUNT_TOKENS' && currentAttempt.phase !== 'GENERATE')) {
      throw new AiCapabilityError('UNAVAILABLE');
    }

    const snapshotBounds = bounds;
    const taskCaps = {
      maxPhysicalCalls: Math.min(snapshotBounds.maxPhysicalCalls, currentHardCaps.maxPhysicalCalls, vibiAuthorization?.maxPhysicalCallsPerTask ?? Infinity),
      maxCountCalls: Math.min(snapshotBounds.maxCountCalls, currentHardCaps.maxCountCalls),
      maxGenerateCalls: Math.min(snapshotBounds.maxGenerateCalls, currentHardCaps.maxGenerateCalls),
      maxLogicalSteps: Math.min(snapshotBounds.maxLogicalSteps, currentHardCaps.maxLogicalSteps),
      maxInputTokens: Math.min(snapshotBounds.maxInputTokens, currentHardCaps.maxInputTokens, vibiAuthorization?.maxInputTokensPerTask ?? Infinity),
      maxOutputTokens: Math.min(snapshotBounds.maxOutputTokens, currentHardCaps.maxOutputTokens, vibiAuthorization?.maxOutputTokensPerTask ?? Infinity),
    };
    const phaseOutputLimit = isReviewRequest ? qualityBounds!.reviewOutputTokens
      : requestPhase === 'PLAN' ? snapshotBounds.planOutputTokens
        : requestPhase === 'DECIDE' ? snapshotBounds.decideOutputTokens
        : requestPhase === 'ANALYZE' && !isQuality && requestRow.provider === 'groq'
          ? snapshotBounds.groqAnalyzeOutputTokens
          : requestPhase === 'ANALYZE' ? snapshotBounds.analyzeOutputTokens
            : requestPhase === 'SYNTH' && !isQuality && requestRow.provider === 'groq'
              ? snapshotBounds.groqSynthOutputTokens : snapshotBounds.synthOutputTokens;
    const profileInputLimit = providerProfile.maxInputTokens;
    const profileOutputLimit = providerProfile.maxOutputTokens;
    const packedInputLimit = isQuality
      ? Math.min(qualityBounds!.maxPackedInputTokens, profileInputLimit)
      : profileInputLimit;
    const maxOutputTokens = preparedMaxOutputTokens!;
    if ((preparedInputTokens ?? 0) > packedInputLimit || (preparedInputTokens ?? 0) > taskCaps.maxInputTokens
      || maxOutputTokens > Math.min(phaseOutputLimit, profileOutputLimit)) {
      throw new AiCapabilityError('UNAVAILABLE');
    }

    const stepEntries = Object.entries(parsedJournal.data.steps);
    const stableStepIds = stepEntries.map(([, step]) => step.stepId);
    if (stepEntries.some(([key, step]) => key !== step.stepId)
      || new Set(stableStepIds).size !== stableStepIds.length || stableStepIds.length > taskCaps.maxLogicalSteps) {
      throw new AiCapabilityError('UNAVAILABLE');
    }
    const postRefinementReviewsUsed = stepEntries.filter(([key, step]) =>
      /^report-review-[12]$/u.test(key) && step.stepId === key && step.status !== 'PENDING').length;
    if (isQuality && postRefinementReviewsUsed > (parsedJournal.data.quality?.refinementsUsed ?? 0)) {
      throw new AiCapabilityError('UNAVAILABLE');
    }
    const startedAt = Date.parse(parsedJournal.data.asOf);
    const totalTaskTime = task.deadlineAt.getTime() - startedAt;
    const phaseTimeout = isReviewRequest ? qualityBounds!.reviewTimeoutMs
      : requestPhase === 'PLAN' ? snapshotBounds.planTimeoutMs
        : requestPhase === 'DECIDE' ? snapshotBounds.decideTimeoutMs
          : requestPhase === 'ANALYZE' ? snapshotBounds.analyzeTimeoutMs : snapshotBounds.synthTimeoutMs;
    if (!Number.isFinite(startedAt) || totalTaskTime < 0
      || totalTaskTime > Math.min(snapshotBounds.hardDeadlineMs, currentHardCaps.hardDeadlineMs)) {
      throw new AiCapabilityError('UNAVAILABLE');
    }
    const stableProviderPin = currentIntent.providerPin ?? parsedJournal.data.providerPin;
    const suffix = isQuality ? getResearchFinalizationSuffixReserve({
      synthesisCompleted: requestPhase === 'SYNTH',
      reviewCompleted: isReviewRequest || Boolean(persistedReview),
      refinementsUsed: parsedJournal.data.quality?.refinementsUsed ?? 0,
      postRefinementReviewsUsed,
      repairsUsed: parsedJournal.data.quality?.repairsUsed ?? 0,
      requiresCount: stableProviderPin === undefined || stableProviderPin === 'gemini',
    }, qualityBounds!) : { physicalCalls: 0, generateCalls: 0, countCalls: 0, logicalSteps: 0, inputTokens: 0, outputTokens: 0,
      callTimeMs: 0, checkpointMarginMs: 0 };
    if (task.deadlineAt.getTime() - this.now() < phaseTimeout + suffix.callTimeMs + suffix.checkpointMarginMs) {
      throw new AiCapabilityError('UNAVAILABLE');
    }

    const resourcePrefix = `${safeResourceRef({ kind: 'RESEARCH_TASK', id: fence.taskId })}:`;
    const attemptRows = await tx.aiProviderAttempt.findMany({
      where: { request: { callerService: 'ai-service', capability: 'research-text', ownerResourceRef: { startsWith: resourcePrefix } } },
      select: {
        id: true, requestRowId: true, phase: true, dispatchState: true, outcome: true,
        reservedInputTokens: true, observedInputTokens: true, reservedOutputTokens: true, observedOutputTokens: true,
        request: { select: { requestId: true, provider: true, ownerResourceRef: true, deadlineAt: true, inputHash: true, routingSnapshot: true } },
      },
    });
    if (!Array.isArray(attemptRows)) throw new AiCapabilityError('UNAVAILABLE');
    const currentLedgerAttempt = attemptRows.find((candidate) => candidate.id === currentAttempt.id
      && candidate.requestRowId === currentAttempt.requestRowId && candidate.dispatchState === 'RESERVED');
    if (!currentLedgerAttempt || currentLedgerAttempt.requestRowId !== requestRow.id) {
      throw new AiCapabilityError('UNAVAILABLE');
    }

    const activeStates = new Set(['RESERVED', 'DISPATCHING', 'SETTLED', 'UNKNOWN']);
    let physicalCalls = 0;
    let countCalls = 0;
    let generateCalls = 0;
    let inputTokens = 0;
    let outputTokens = 0;

    for (const ledgerAttempt of attemptRows) {
      if (!activeStates.has(ledgerAttempt.dispatchState)) continue;
      if (ledgerAttempt.phase !== 'COUNT_TOKENS' && ledgerAttempt.phase !== 'GENERATE') continue;
      physicalCalls += 1;
      if (ledgerAttempt.phase === 'COUNT_TOKENS') countCalls += 1;
      else generateCalls += 1;
      if (ledgerAttempt.phase === 'GENERATE') {
        const reservedInput = ledgerAttempt.reservedInputTokens;
        const observedInput = ledgerAttempt.observedInputTokens;
        const reservedOutput = ledgerAttempt.reservedOutputTokens;
        const observedOutput = ledgerAttempt.observedOutputTokens;
        if (typeof reservedInput !== 'number' || !Number.isSafeInteger(reservedInput) || reservedInput < 0
          || typeof reservedOutput !== 'number' || !Number.isSafeInteger(reservedOutput) || reservedOutput < 0
          || observedInput !== null && observedInput !== undefined && (!Number.isSafeInteger(observedInput) || observedInput < 0)
          || observedOutput !== null && observedOutput !== undefined && (!Number.isSafeInteger(observedOutput) || observedOutput < 0)
          || ledgerAttempt.dispatchState === 'SETTLED' && (observedInput === null || observedInput === undefined
            || observedOutput === null || observedOutput === undefined)) throw new AiCapabilityError('UNAVAILABLE');
        if (Math.max(reservedInput, observedInput ?? 0) > packedInputLimit) throw new AiCapabilityError('UNAVAILABLE');
        inputTokens += ledgerAttempt.dispatchState === 'SETTLED'
          ? observedInput ?? 0
          : Math.max(reservedInput, observedInput ?? 0);
        outputTokens += ledgerAttempt.dispatchState === 'SETTLED'
          ? observedOutput ?? 0
          : Math.max(reservedOutput, observedOutput ?? 0);
      }
    }

    const currentAttempts = attemptRows.filter((candidate) => candidate.requestRowId === requestRow.id
      && activeStates.has(candidate.dispatchState));
    if (currentAttempt.phase === 'COUNT_TOKENS' && !currentAttempts.some((a) => a.phase === 'GENERATE')) {
      physicalCalls += 1;
      generateCalls += 1;
      inputTokens += preparedInputTokens ?? 0;
      outputTokens += maxOutputTokens;
    }

    if (physicalCalls + suffix.physicalCalls > taskCaps.maxPhysicalCalls
      || countCalls + suffix.countCalls > taskCaps.maxCountCalls
      || generateCalls + suffix.generateCalls > taskCaps.maxGenerateCalls
      || stableStepIds.length + suffix.logicalSteps > taskCaps.maxLogicalSteps
      || inputTokens + suffix.inputTokens > taskCaps.maxInputTokens
      || outputTokens + suffix.outputTokens > taskCaps.maxOutputTokens) {
      throw new AiCapabilityError('UNAVAILABLE');
    }
  }

  private async updateAttempt(row: any, attempt: any, generation: number,
    state: 'NOT_SENT' | 'RESERVED' | 'DISPATCHING' | 'SETTLED' | 'UNKNOWN', data: Record<string, unknown>, requireDispatched: boolean): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const authority = await tx.aiRuntimeAuthority.findUnique({ where: { id: 'ai' }, select: { generation: true, state: true } });
      if (!authority || authority.generation !== generation || authority.state === 'FROZEN') throw new AiCapabilityError('UNAVAILABLE');
      const request = await tx.aiProviderRequest.findUnique({ where: { id: row.id }, select: { dispatchGeneration: true } });
      if (!request || request.dispatchGeneration !== generation) throw new AiCapabilityError('UNAVAILABLE');
      const priorStates: ('NOT_SENT' | 'RESERVED' | 'DISPATCHING')[] = requireDispatched ? ['DISPATCHING'] : ['NOT_SENT', 'RESERVED', 'DISPATCHING'];
      const updated = await tx.aiProviderAttempt.updateMany({ where: { id: attempt.id, dispatchState: { in: priorStates } }, data: { ...data, dispatchState: state } });
      if (!updated.count) throw new AiCapabilityError('UNAVAILABLE');
    });
  }

  private async writeRequestResult(rowId: string, generation: number, status: string, result: SafeStoredResult, expiresAt?: Date): Promise<void> {
    for (let attempt = 0; attempt < 2; attempt += 1) {
      try {
        await this.prisma.$transaction(async (tx) => {
          const authority = await tx.aiRuntimeAuthority.findUnique({ where: { id: 'ai' }, select: { generation: true, state: true } });
          if (!authority || authority.generation !== generation || authority.state === 'FROZEN') throw new AiCapabilityError('UNAVAILABLE');
          const updated = await tx.aiProviderRequest.updateMany({ where: { id: rowId, dispatchGeneration: generation }, data: {
            status, result: result as Prisma.InputJsonValue, ...(expiresAt ? { resultExpiresAt: expiresAt } : {}),
          } });
          if (!updated.count) throw new AiCapabilityError('UNAVAILABLE');
        }, { timeout: 15_000 });
        return;
      } catch (error) {
        const closedTransaction = typeof error === 'object' && error !== null && 'code' in error && error.code === 'P2028';
        if (status !== 'SETTLED' || attempt !== 0 || !closedTransaction) throw error;
      }
    }
  }

  private async recordUnknown(row: any, attempt: any, generation: number, error: unknown, phase: 'COUNT_TOKENS' | 'GENERATE',
    requestId: string, traceId: string | undefined, deadlineAt: number, elapsedMs: number, responseReceived = false,
    failedBeforeDispatch = false, observed?: { usage: ProviderUsage; responseHash: string }): Promise<boolean> {
    const providerError = error instanceof GeminiProviderError ? error : undefined;
    const rateLimited = providerError?.providerStatus === 429;
    const transientUnavailable = providerError?.providerStatus === 500 || providerError?.providerStatus === 503;
    const requestedCooldownMs = providerError?.retryAfterMs;
    const fallbackCooldownMs = rateLimited ? 60_000 : 30_000;
    const cooldownMs = rateLimited || transientUnavailable
      ? Math.min(300_000, Math.max(1_000, Math.floor(Number.isFinite(requestedCooldownMs) ? requestedCooldownMs! : fallbackCooldownMs))) : undefined;
    const cooldownUntil = cooldownMs ? this.now() + cooldownMs : undefined;
    const baseOutcome = failedBeforeDispatch ? `${phase}_DISPATCH_MARKER_FAILED`
      : providerError
      ? `${phase}_${providerError.category}_${providerError.providerStatus ?? 'UNKNOWN'}` : `${phase}_UNKNOWN`;
    const cooldownOutcome = rateLimited && cooldownUntil !== undefined ? `|COOLDOWN_UNTIL_${cooldownUntil}`
      : transientUnavailable && cooldownUntil !== undefined ? `|COOLDOWN_UNTIL=${cooldownUntil}` : '';
    const safeFields = error instanceof GeminiProviderError ? error.safeFieldPaths : [];
    const safeFieldOutcome = safeFields.length ? `|FIELDS=${safeFields.join(',')}` : '';
    const diagnosticCode = error instanceof GeminiProviderError ? error.diagnosticCode : undefined;
    const diagnosticOutcome = diagnosticCode ? `|DIAG=${diagnosticCode}` : '';
    const googleStatusOutcome = error instanceof GeminiProviderError && error.googleStatus ? `|GOOGLE_STATUS=${error.googleStatus}` : '';
    const shape = error instanceof GeminiProviderError ? error.requestShape : undefined;
    const shapeOutcome = shape ? `|SHAPE_BYTES=${shape.bodyBytes}|SHAPE_TOOLS=${shape.toolCount}`
      + `|SHAPE_DECLARATIONS=${shape.functionDeclarationCount}|SHAPE_DUPLICATE_NAMES=${shape.duplicateFunctionNames}`
      + `|SHAPE_ALLOWED_MATCH=${shape.allowedFunctionNamesMatch}|SHAPE_ALLOWED_NAMES=${shape.allowedFunctionNameCount}`
      + `|SHAPE_CALLING_MODE=${shape.functionCallingMode ?? 'NONE'}|SHAPE_SCHEMA_BYTES=${shape.schemaBytes}`
      + `|SHAPE_ANYOF=${shape.anyOfCount}|SHAPE_PARAMETER_CONFLICTS=${shape.parameterSchemaConflictCount}`
      + `|SHAPE_THINKING_CONFLICT=${shape.thinkingConfigConflict}`
      + `|SHAPE_MAX_OUTPUT_TOKENS=${shape.maxOutputTokens ?? 'NONE'}|SHAPE_THINKING_LEVEL=${shape.thinkingLevel ?? 'NONE'}` : '';
    const hop = providerError ? 'AI_GEMINI_TRANSPORT' : error instanceof AiProviderInputError ? 'AI_PROVIDER_REGISTRY' : 'AI_CAPABILITY_SERVICE';
    const abortCause = providerError && ['LOCAL_DEADLINE_EXCEEDED', 'CALLER_ABORTED', 'TASK_LEASE_RENEWAL_FAILED', 'OWNER_WRITER_RENEWAL_FAILED']
      .includes(providerError.category) ? providerError.category : 'NONE';
    const certainty: DispatchCertainty = failedBeforeDispatch ? 'NOT_SENT'
      : providerError?.dispatchCertainty ?? (providerError?.providerStatus !== undefined || responseReceived ? 'SENT' : 'UNKNOWN');
    const origin = providerError?.category === 'RESPONSE_TOO_LARGE' ? 'LOCAL_RUNTIME'
      : providerError?.providerStatus !== undefined ? 'GEMINI'
      : providerError
        ? abortCause !== 'NONE' || ['REQUEST_LIMIT_EXCEEDED', 'RESPONSE_TOO_LARGE'].includes(providerError.category)
          ? 'LOCAL_RUNTIME' : providerError.networkCode || providerError.category === 'TRANSPORT_FAILURE' ? 'NETWORK' : 'GEMINI'
        : 'AI_SERVICE';
    const safeTrace = safeTraceId(traceId);
    const remainingMs = Math.min(3_600_000, Math.max(0, Math.floor(deadlineAt - this.now())));
    const elapsed = Math.min(3_600_000, Math.max(0, Math.floor(elapsedMs)));
    const diagnostics = `|ORIGIN=${origin}|HOP=${hop}|HTTP=${providerError?.providerStatus ?? 'NONE'}`
      + `|NETWORK=${providerError?.networkCode ?? 'NONE'}|ABORT=${abortCause}|ELAPSED_MS=${elapsed}|REMAINING_MS=${remainingMs}`
      + `|REQUEST_ID=${requestId}|ATTEMPT_ID=${attempt.attemptId}${safeTrace ? `|TRACE_ID=${safeTrace}` : ''}|CERTAINTY=${certainty}`;
    const outcome = `${baseOutcome}${cooldownOutcome}${safeFieldOutcome}${diagnosticOutcome}${googleStatusOutcome}${shapeOutcome}${diagnostics}`;
    let recorded = false;
    try {
      await this.updateAttempt(row, attempt, generation, failedBeforeDispatch ? 'NOT_SENT' : 'UNKNOWN',
        { outcome, settledAt: new Date(this.now()), ...(observed ? {
          observedInputTokens: observed.usage.inputTokens, observedOutputTokens: observed.usage.outputTokens, responseHash: observed.responseHash,
        } : {}) }, !failedBeforeDispatch);
      recorded = true;
    } catch { /* Preserve the fence when durable transport certainty cannot be recorded. */ }
    if (!failedBeforeDispatch && (rateLimited || transientUnavailable) && row.projectId && row.model) {
      const bucketId = isRecord(row.routingSnapshot) && typeof row.routingSnapshot.bucketId === 'string'
        ? row.routingSnapshot.bucketId : undefined;
      try { await this.quota.recordCooldown(row.projectId, row.model, this.now(), cooldownMs!, bucketId); } catch { /* Keep the durable UNKNOWN outcome. */ }
      if (transientUnavailable && (providerError?.providerStatus === 503 || diagnosticCode === 'PROVIDER_OVERLOADED')) {
        await this.quota.recordModelDegradedHint?.(row.model, row.projectId, this.now(), cooldownMs!).catch(() => undefined);
      }
    }
    return recorded;
  }

  private scopeLimits(row: any, profile: ProviderProfile): ScopeLimit[] {
    if (row.callerService === VIBI_QUALIFICATION_CALLER) {
      const grantId = isRecord(row.routingSnapshot) ? row.routingSnapshot.vibiQualificationGrantId : undefined;
      if (typeof grantId !== 'string') throw new AiCapabilityError('FORBIDDEN');
      return [{ scopeKey: `qualification:vibi:${grantId}`, limit: profile.pricing.globalDailyUsdMicros }];
    }
    const budgetVersion = profile.routingGroup ? AI_POLICY.operator.budget.pricingVersion : profile.pricing.version;
    const scopes: ScopeLimit[] = [
      { scopeKey: `global:${budgetVersion}`, limit: null },
      { scopeKey: `project:${profile.projectId}:${profile.model}:${budgetVersion}`, limit: null },
    ];
    const learnerCapability = row.capability === 'operator-decision' || row.capability === 'companion-text';
    if (learnerCapability && row.callerService !== GROQ_QUALIFICATION_CALLER && row.callerService !== VIBI_QUALIFICATION_CALLER) {
      const actorHash = typeof row.ownerResourceRef === 'string' ? /(?:^|:)actor-([a-f0-9]{64})$/u.exec(row.ownerResourceRef)?.[1] : undefined;
      if (!actorHash) throw new AiCapabilityError('UNAVAILABLE');
    } else {
      const ownerScope = resourceScope(row.ownerResourceRef, row.capability as AiCapability, profile.pricing.version, profile.pricing.actorDailyUsdMicros);
      if (ownerScope) scopes.push({ scopeKey: ownerScope.key, limit: null });
    }
    return (profile.provider === 'deepseek' || profile.provider === 'vibi') && profile.eligibilityState === 'ENABLED'
      ? scopes.map(scope => ({ ...scope, limit: null })) : scopes;
  }

  private async budgetActorHash(request: AiCapabilityRequest): Promise<string | undefined> {
    if (request.purpose === 'operator-decision') {
      const taskId = request.resource?.kind === 'OPERATOR_TASK' ? request.resource.id : undefined;
      if (!taskId || request.provenance.taskId !== taskId) throw new AiCapabilityError('FORBIDDEN');
      const task = await this.prisma.learningOperatorTask.findUnique({ where: { id: taskId }, select: { ownerId: true } });
      if (!task || typeof task.ownerId !== 'string' || !task.ownerId) throw new AiCapabilityError('FORBIDDEN');
      if (request.provenance.actorId && request.provenance.actorId !== task.ownerId) throw new AiCapabilityError('FORBIDDEN');
      return createHash('sha256').update(task.ownerId).digest('hex');
    }
    if (request.purpose === 'companion-text') {
      const turnId = request.resource?.kind === 'COMPANION_TURN' ? request.resource.id : undefined;
      const conversationId = request.provenance.conversationId;
      if (!turnId || request.provenance.turnId !== turnId || !conversationId) throw new AiCapabilityError('FORBIDDEN');
      const turn = await this.prisma.learningCompanionTurn.findUnique({ where: { id: turnId }, select: {
        ownerId: true, conversationId: true, conversation: { select: { ownerId: true } },
      } });
      if (!turn || turn.conversationId !== conversationId || !turn.ownerId || turn.ownerId !== turn.conversation.ownerId) {
        throw new AiCapabilityError('FORBIDDEN');
      }
      if (request.provenance.actorId && request.provenance.actorId !== turn.ownerId) throw new AiCapabilityError('FORBIDDEN');
      return createHash('sha256').update(turn.ownerId).digest('hex');
    }
    return undefined;
  }

  private async reserveBudget(row: any, attempt: any, profile: ProviderProfile, request: AiCapabilityRequest, generation: number,
    inputTokens: number, outputTokens: number): Promise<BudgetReservation> {
    const amount = reserveMicros(profile, inputTokens, outputTokens);
    const day = utcDay(new Date(this.now()));
    const scopes = this.scopeLimits(row, profile);
    await this.prisma.$transaction(async (tx) => {
      const authority = await tx.aiRuntimeAuthority.findUnique({ where: { id: 'ai' }, select: { generation: true, state: true } });
      if (!authority || authority.generation !== generation || authority.state !== 'ACTIVE') throw new AiCapabilityError('UNAVAILABLE');
      for (const scope of scopes) await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`ai-provider:usage:${scope.scopeKey}:${day.toISOString().slice(0, 10)}`}))`;
      for (const scope of scopes) {
        const usage = await tx.aiProviderDailyUsage.upsert({ where: { scopeKey_day: { scopeKey: scope.scopeKey, day } },
          create: { id: randomUUID(), scopeKey: scope.scopeKey, day }, update: {} });
        if (scope.limit !== null && usage.actualUsdMicros + usage.reservedUsdMicros + amount > scope.limit) throw new BudgetLimitError();
      }
      for (const scope of scopes) await tx.aiProviderDailyUsage.update({ where: { scopeKey_day: { scopeKey: scope.scopeKey, day } },
        data: { reservedUsdMicros: { increment: amount } } });
      const updated = await tx.aiProviderAttempt.updateMany({ where: { id: attempt.id, dispatchState: 'NOT_SENT' }, data: {
        reservationId: attempt.attemptId, reservedInputTokens: inputTokens,
        reservedOutputTokens: outputTokens, reservedUsdMicros: amount,
      } });
      if (!updated.count) throw new AiCapabilityError('UNAVAILABLE');
    });
    return { day, amount, scopes };
  }

  private async releaseBudget(row: any, attempt: any, generation: number, budget: BudgetReservation): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const authority = await tx.aiRuntimeAuthority.findUnique({ where: { id: 'ai' }, select: { generation: true, state: true } });
      if (!authority || authority.generation !== generation || authority.state === 'FROZEN') throw new AiCapabilityError('UNAVAILABLE');
      for (const scope of budget.scopes) await tx.aiProviderDailyUsage.update({ where: { scopeKey_day: { scopeKey: scope.scopeKey, day: budget.day } },
        data: { reservedUsdMicros: { decrement: budget.amount } } });
    });
  }

  private async settleBudget(row: any, attempt: any, generation: number, budget: BudgetReservation, actual: bigint,
    extracted: ExtractedProviderResult, responseHash: string, rateLimit?: string, accountingLimitExceeded = false): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const authority = await tx.aiRuntimeAuthority.findUnique({ where: { id: 'ai' }, select: { generation: true, state: true } });
      if (!authority || authority.generation !== generation || authority.state === 'FROZEN') throw new AiCapabilityError('UNAVAILABLE');
      for (const scope of budget.scopes) await tx.aiProviderDailyUsage.update({ where: { scopeKey_day: { scopeKey: scope.scopeKey, day: budget.day } },
        data: { reservedUsdMicros: { decrement: budget.amount }, actualUsdMicros: { increment: actual } } });
      const tokenMeta = `${extracted.tokenDetails?.cachedTokens !== undefined ? `|CACHED=${extracted.tokenDetails.cachedTokens}` : ''}`
        + `${extracted.tokenDetails?.reasoningTokens !== undefined ? `|REASONING=${extracted.tokenDetails.reasoningTokens}` : ''}`;
      const deepseekCost = row.provider === 'deepseek'
        ? extracted.reportedCostStatus === 'REPORTED' ? 'REPORTED'
          : extracted.reportedCostStatus === 'MALFORMED' ? 'MALFORMED'
            : actual > 0n ? 'ESTIMATED' : 'MISSING'
        : undefined;
      const updated = await tx.aiProviderAttempt.updateMany({ where: { id: attempt.id, dispatchState: 'DISPATCHING' }, data: {
        dispatchState: 'SETTLED', observedInputTokens: extracted.usage.inputTokens, observedOutputTokens: extracted.usage.outputTokens,
        observedUsdMicros: deepseekCost === 'MISSING' || deepseekCost === 'MALFORMED' ? null : actual,
        responseHash, providerRequestId: extracted.providerRequestId ?? null,
        outcome: deepseekCost ? `SETTLED|DEEPSEEK|COST=${deepseekCost}${accountingLimitExceeded ? '|LIMIT_EXCEEDED' : ''}${rateLimit ? `|${rateLimit}` : ''}${tokenMeta}`
          : row.provider === 'groq' && extracted.reportedCostStatus === 'MALFORMED'
          ? 'GROQ_COST_MALFORMED_UNRECONCILED'
          : row.provider === 'vibi' && accountingLimitExceeded ? 'VIBI_ACCOUNTING_LIMIT_EXCEEDED'
              : row.provider === 'vibi' ? `SETTLED|VIBI|COST=${extracted.reportedCostStatus === 'MALFORMED' ? 'MALFORMED'
                : extracted.reportedCostStatus === 'REPORTED' ? 'REPORTED' : 'ESTIMATED'}${rateLimit ? `|${rateLimit}` : ''}${tokenMeta}`
                : rateLimit ? `SETTLED|GROQ|${rateLimit}${tokenMeta}` : `SETTLED${tokenMeta}`,
        settledAt: new Date(this.now()),
      } });
      if (!updated.count) throw new AiCapabilityError('UNAVAILABLE');
    });
  }

  private async holdGroqUsageUnknown(row: any, attempt: any, generation: number, budget: BudgetReservation,
    error: GroqProviderError, responseHash?: string): Promise<void> {
    const actualUsdMicros = error.reportedCostStatus === 'REPORTED' ? error.actualUsdMicros : undefined;
    const vibi = row.provider === 'vibi';
    const providerLabel = row.provider === 'deepseek' ? 'DEEPSEEK' : vibi ? 'VIBI' : 'GROQ';
    const overload = error.providerStatus === 503;
    await this.prisma.$transaction(async (tx) => {
      const authority = await tx.aiRuntimeAuthority.findUnique({ where: { id: 'ai' }, select: { generation: true, state: true } });
      if (!authority || authority.generation !== generation || authority.state === 'FROZEN') throw new AiCapabilityError('UNAVAILABLE');
      const request = await tx.aiProviderRequest.findUnique({ where: { id: row.id }, select: { dispatchGeneration: true } });
      if (!request || request.dispatchGeneration !== generation) throw new AiCapabilityError('UNAVAILABLE');
      if (actualUsdMicros !== undefined) {
        for (const scope of budget.scopes) await tx.aiProviderDailyUsage.update({
          where: { scopeKey_day: { scopeKey: scope.scopeKey, day: budget.day } },
          data: { reservedUsdMicros: { decrement: budget.amount }, actualUsdMicros: { increment: actualUsdMicros } },
        });
      }
      const updated = await tx.aiProviderAttempt.updateMany({ where: { id: attempt.id, dispatchState: 'DISPATCHING' }, data: {
        dispatchState: 'UNKNOWN', observedInputTokens: null, observedOutputTokens: null,
        ...(actualUsdMicros !== undefined ? { reservedUsdMicros: 0n, observedUsdMicros: actualUsdMicros } : {}),
        ...(responseHash ? { responseHash } : {}), ...(error.providerRequestId ? { providerRequestId: error.providerRequestId } : {}),
        outcome: `GENERATE_${providerLabel}_${error.category}_HTTP_${error.providerStatus ?? 'NONE'}`
          + `|ORIGIN=${error.errorOrigin}|CERTAINTY=${error.dispatchCertainty}|USAGE=UNKNOWN|COST=${error.reportedCostStatus}`
          + (error.malformedDetail === 'JSON_VALIDATION_FAILED' ? '|DIAG=JSON_VALIDATION_FAILED' : '')
          + (error.providerStatus === 429 || overload
            ? `|RETRY_UNTIL=${this.now() + (error.retryAfterMs ?? (overload ? 30_000 : 60_000))}` : '')
          + (vibi && actualUsdMicros !== undefined && actualUsdMicros > budget.amount ? '|COST_ANOMALY=UNRECONCILED' : ''),
        settledAt: new Date(this.now()),
      } });
      if (!updated.count) throw new AiCapabilityError('UNAVAILABLE');
    });
  }

  private toView(row: any): AiRequestView {
    if (!row) throw new AiCapabilityError('NOT_FOUND');
    const stored = parseStoredResult(row.result);
    const expired = row.resultExpiresAt && new Date(row.resultExpiresAt).getTime() <= this.now();
    const attempts = Array.isArray(row.attempts) ? row.attempts : [];
    let status: AiRequestView['status'] = row.status === 'ADMITTED' ? 'NOT_SENT'
      : row.status === 'RUNNING' ? 'RUNNING'
        : ['NOT_SENT', 'PENDING', 'RUNNING', 'SETTLED', 'FAILED', 'UNKNOWN'].includes(row.status) ? row.status : 'UNKNOWN';
    let reason = stored.reason;
    if (status === 'RUNNING' && attempts.some((attempt: any) => attempt.dispatchState === 'DISPATCHING' && new Date(attempt.deadlineAt).getTime() <= this.now())) {
      status = 'UNKNOWN'; reason = 'UNKNOWN_OUTCOME';
    }
    if (row.status === 'RUNNING' && attempts.some((attempt: any) => attempt.phase === 'GENERATE' && attempt.dispatchState === 'SETTLED') && !stored.payload) {
      status = 'UNKNOWN'; reason = 'INTEGRITY_FAILURE';
    }
    const dispatchCertainty = aggregateDispatchCertainty(attempts);
    const availability = status === 'UNKNOWN' ? 'UNKNOWN'
      : reason === 'QUOTA_EXCEEDED' ? 'QUOTA_EXCEEDED'
        : reason === 'UNAVAILABLE' || reason === 'SOURCE_UNAVAILABLE' ? 'UNAVAILABLE' : 'AVAILABLE';
    const view = aiRequestViewSchema.parse({ requestId: row.requestId, status,
      ...(reason ? { reason } : {}), harness: { version: 1, runId: row.id, requestId: row.requestId, phase: 'PROVIDER',
        state: status === 'NOT_SENT' ? 'QUEUED' : status === 'PENDING' || status === 'RUNNING' ? 'RUNNING'
          : status === 'SETTLED' ? 'COMPLETED' : status === 'UNKNOWN' ? 'UNKNOWN'
            : reason === 'EXPIRED' ? 'EXPIRED' : 'FAILED', availability, dispatchCertainty,
        ...(reason ? { reason } : {}), resultStatus: status === 'SETTLED' ? 'ANSWER' : status === 'UNKNOWN' ? 'UNKNOWN'
          : status === 'FAILED' ? 'FAILED' : 'NONE' },
      ...(!expired && stored.usage ? { usage: stored.usage } : {}),
      ...(!expired && stored.payload ? { result: stored.payload } : {}),
      expiresAt: (row.resultExpiresAt ?? row.deadlineAt).toISOString(),
    });
    return view;
  }
}

class BudgetLimitError extends Error {}
