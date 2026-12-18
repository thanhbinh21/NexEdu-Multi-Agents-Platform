import { BackgroundWorkerReadiness } from '../learning-operator/jobs/background-worker-readiness.js';
import { createHash, randomUUID } from 'node:crypto';
import { RemoteOwnerClient } from '../integrations/learning/remote-owner.client.js';
import { validateResearchContext, researchContextAdditionalText } from '../integrations/learning/research-context-validation.js';
import { AI_UNIFIED_LIMITS, aiContextPacketV1Schema, researchContextPacketV1Schema, type AiContextPacketV1 } from '@lms/types';
import { aiInferenceIntentV1Schema, buildAiProviderRouteSetConsent, isCurrentAiProviderRouteSetConsent, routeMeetsRequirements,
  unifiedRouteSetProfileVersion, type AiInferenceIntentV1, type AiProviderRouteSetConsentV1, type TaskClass,
  type TaskRequirementsV1, type UnifiedChildExecutionFence } from '../agent-core/policies/canonical-routes.js';
import { Inject, Injectable, Optional, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { z } from 'zod';
import {
  AI_REQUEST_MAX_BYTES, aiCapabilityRequestSchema, aiCapabilitySchema, aiRequestReasonSchema, aiRequestViewSchema,
  companionGenerationInputSchema, companionReadDecisionInputV1Schema,
  backupConsentProfileSchema, RESEARCH_GRAPH_BOUNDS, RESEARCH_GRAPH_V2_BOUNDS, RESEARCH_QUALITY_BOUNDS_V3, RESEARCH_QUALITY_BOUNDS_V4,
  RESEARCH_QUALITY_BOUNDS_V6, RESEARCH_QUALITY_BOUNDS_V7,
  researchBackupClaimSchema, researchEvidenceV1Schema, researchExecutionJournalV1Schema, researchExecutionJournalV2Schema,
  researchGoalContextPacketV1Schema, researchQualityStepResultV1Schema, researchReportDocumentV1Schema, researchResultV1Schema,
  researchBriefV1Schema, researchLiteAcceptedBriefV1Schema, startResearchInputV1Schema,
  type AiCapability, type AiCapabilityRequest, type AiRequestReason, type AiRequestView,
  type BackupConsentProfile,
} from '@lms/types';
import { serviceBodyHash } from '@lms/nestjs-common';
import { getCacheClient } from '@lms/cache';
import { Prisma as PrismaRuntime } from '../generated/prisma/index.js';
import type { Prisma } from '../generated/prisma/index.js';
import { PrismaService } from '../infrastructure/prisma/prisma.service.js';
import { recordAiProviderAttempt } from '../observability/ai-runtime-metrics.service.js';
import { AI_POLICY, GROQ_MODEL, capabilityScope, deriveAgentRoutingRequirements, loadGroqProfile,
  loadDeepSeekServingProfile, loadVibiQualificationProfile, resolveAgentRouting, type ProviderProfile,
  type VibiModel } from '../agent-core/policies/ai-policy.js';
import { AiProviderInputError, AiProviderRegistry, sanitizeCapabilityProfile,
  type ExtractedProviderResult, type PreparedProviderRequest, type ProviderUsage } from '../infrastructure/llm/provider-registry.js';
import { OpenAiCompatibleProviderAdapter, OpenAiCompatibleProviderError, OpenAiCompatibleProviderTransport } from '../infrastructure/llm/openai-compatible-provider.js';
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
  APPROVED_PUBLISHER_SCOPE_V2, PUBLISHER_INDEX_POLICY_VERSION,
  PUBLISHER_INDEX_POLICY_VERSION_V2 } from '../learning-research/publisher-manifest.js';
import {
  assessResearchGoalCoverage,
  buildStandaloneResearchLiteBrief,
  isResearchCriterionEvidenceV2ConfigValid,
  resolveDevelopmentSsrcDemoBinding,
  buildCriterionEvidenceV2VerifierPacket, selectResearchContextForGoals } from '../learning-research/research-quality.js';
import { hashCriterionEvidencePacket } from '../learning-research/criterion-evidence-verifier.js';
import { getResearchFinalizationSuffixReserve, resolveResearchExecutionBounds, ResearchExecutionBoundsError,
  type ResearchQualityExecutionBounds } from '../learning-research/research-execution-bounds.js';
import {
  evaluateResearchExecutionSessionAndWindow,
  RESEARCH_MODEL_DISPATCH_MAX_AGE_MS,
  resolveCurrentResearchExecutionSessionId,
} from '../learning-research/research-execution-session.js';
import { resolveAiProcessRole } from '../process-role.js';
import { AiGovernanceService, governanceFeatureFor, lockAiGovernanceRevision, type GovernanceFeature } from './ai-governance.service.js';
import { AgentAccountClient } from '../integrations/auth/agent-account.client.js';
import { isApprovedKnowledgeExportProfile } from '../learning-companion/companion-grounding.js';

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
  CAPACITY_WAIT: { statusCode: 429, message: 'Trợ lý đang bận. Vui lòng thử lại sau.' },
  CAPABILITY_UNAVAILABLE: { statusCode: 503, message: 'Chức năng này hiện chưa khả dụng.' },
  INVALID_INPUT: { statusCode: 400, message: 'Yêu cầu AI chưa đúng định dạng.' },
  FORBIDDEN: { statusCode: 403, message: 'Dịch vụ chưa được cấp quyền cho yêu cầu này.' },
  CONSENT_STALE: { statusCode: 409, message: 'Thông tin đồng ý AI đã thay đổi. Vui lòng tải lại trước khi tiếp tục.' },
  REQUEST_MISMATCH: { statusCode: 409, message: 'Mã yêu cầu đã được dùng cho nội dung khác.' },
  NOT_FOUND: { statusCode: 404, message: 'Không tìm thấy yêu cầu AI.' },
  QUOTA_EXCEEDED: { statusCode: 429, message: 'AI hiện tạm thời không khả dụng. Vui lòng thử lại sau.' },
  UNAVAILABLE: { statusCode: 503, message: 'AI hiện tạm thời không khả dụng. Vui lòng thử lại sau.' },
  AI_FEATURE_DISABLED: { statusCode: 503, message: 'Tính năng AI này đang tạm ngưng. Vui lòng thử lại sau.' },
};

export type ResearchDispatchFence = {
  taskId: string;
  workflowEpoch: number;
  leaseToken: number;
  inferenceWorkflowEpoch?: number;
  capacityRevision?: number;
  lane?: 'RESEARCH';
  slot?: number;
  permitValidUntil?: number;
};

export type UnifiedConsentDisclosureSection = {
  slot: string;
  providerId: string;
  modelId: string;
  disclosure: string;
  region: string;
  retention: string;
};
type UnifiedDisclosure = Pick<ProviderProfile,'profileVersion'|'termsVersion'|'disclosure'>;
export type UnifiedConsentProfile = UnifiedDisclosure & {
  consentSummary: string;
  disclosureSections: UnifiedConsentDisclosureSection[];
  routeSet:AiProviderRouteSetConsentV1;
  routeDisclosures:Array<AiProviderRouteSetConsentV1['approvedRoutes'][number]&{disclosure:string;region:string;retention:string}>;
};
const UNIFIED_CONSENT_SUMMARY = 'NexEdu AI sử dụng câu hỏi và thông tin học tập bạn cho phép chia sẻ để hỗ trợ học tập. AI có thể mắc lỗi. Bạn có thể xem và quản lý dữ liệu đã lưu.';
function unifiedDisclosure({profileVersion,termsVersion,disclosure}: ProviderProfile): UnifiedDisclosure {
  return {profileVersion,termsVersion,disclosure};
}
const UNIFIED_ROUTE_TASK_CLASSES:TaskClass[]=['GROUNDED_CHAT','NATIVE_DECISION','STUDY_TURN','KNOWLEDGE_SYNTHESIS'];
function routeSupportsUnified(profile:ProviderProfile) {
  const route=profile.canonicalRoute;
  return Boolean(route&&(route.options.unifiedWireMode==='NATIVE_TOOLS'?route.capabilities.tools:route.capabilities.structuredOutput!=='NONE'));
}
function taskPurpose(taskClass:TaskClass):'MAIN'|'STUDY'|'ANALYSIS' {
  return taskClass==='STUDY_TURN'?'STUDY':taskClass==='KNOWLEDGE_SYNTHESIS'?'ANALYSIS':'MAIN';
}
function unifiedRouteSetDisclosure(profiles:ProviderProfile[]):UnifiedConsentProfile {
  const routes=profiles.filter(routeSupportsUnified);
  const routeSet=buildAiProviderRouteSetConsent(routes.flatMap(profile=>profile.canonicalRoute?[profile.canonicalRoute]:[]));
  const routeDisclosures=routeSet.approvedRoutes.flatMap(binding=>{
    const profile=routes.find(candidate=>candidate.canonicalRoute?.slot===binding.slot&&candidate.profileVersion===binding.profileVersion);
    return profile?[{...binding,disclosure:profile.disclosure,region:profile.canonicalRoute!.region,retention:profile.canonicalRoute!.retention}]:[];
  });
  const disclosureSections: UnifiedConsentDisclosureSection[] = routeDisclosures.map(route => ({
    slot: route.slot,
    providerId: route.providerId,
    modelId: route.modelId,
    disclosure: route.disclosure,
    region: route.region,
    retention: route.retention,
  }));
  const disclosure=routeDisclosures.map(route=>`${route.slot} ${route.providerId} (${route.modelId}): ${route.disclosure} Region: ${route.region}. Retention: ${route.retention}.`).join('\n');
  const termsMaterial=routeDisclosures.map(({bindingId,disclosure:routeDisclosure,region,retention})=>({bindingId,disclosure:routeDisclosure,region,retention}));
  const termsVersion='unified-terms-v1.'+createHash('sha256').update(JSON.stringify(termsMaterial)).digest('hex').slice(0,32);
  return {
    profileVersion:unifiedRouteSetProfileVersion(routeSet),
    termsVersion,
    disclosure,
    consentSummary: UNIFIED_CONSENT_SUMMARY,
    disclosureSections,
    routeSet,
    routeDisclosures,
  };
}
type UnifiedSourceRevalidation = (packet: AiContextPacketV1, signal: AbortSignal, profileId: string) => Promise<AiContextPacketV1>;

export class AiCapabilityError extends Error {
  readonly statusCode: number;
  readonly messageVi: string;
  constructor(readonly code: keyof typeof BUSINESS_CODES, statusCode?: number, readonly consentProfile?: UnifiedDisclosure|UnifiedConsentProfile) {
    super(code);
    this.name = 'AiCapabilityError';
    this.statusCode = statusCode ?? BUSINESS_CODES[code].statusCode;
    this.messageVi = BUSINESS_CODES[code].message;
  }
}

export type AiProviderFailureDiagnosticCode = 'FINISH_LENGTH' | 'INVALID_UNIFIED_RESULT';
export type AiProviderFailureDiagnostic = { provider: 'gemini' | 'openrouter' | 'groq' | 'deepseek' | 'vibi' | 'openai-compatible'; phase: 'COUNT_TOKENS' | 'GENERATE'; category: string;
  errorOrigin: 'PROVIDER' | 'LOCAL_RUNTIME' | 'NETWORK' | 'ACCOUNTING' | 'AUTHORIZATION' | 'VALIDATION' | 'UNKNOWN'; providerStatus?: number;
  diagnostic?: AiProviderFailureDiagnosticCode };
export type AiAccountingCertainty =
  | 'ZERO_NOT_DISPATCHED'
  | 'REPORTED'
  | 'ESTIMATED'
  | 'UNREPORTED_NONZERO_POSSIBLE'
  | 'UNREPORTED_CONSERVATIVE_HOLD'
  | 'MALFORMED';
export type AiCapabilityPreparation =
  | { status: 'PREPARED'; dispatchCertainty: 'NOT_SENT'; requestId: string; purpose: AiCapability; resource: AiCapabilityRequest['resource'];
      profileVersion: string; model: string; requestBytes: { countTokens: number; generation: number };
      requestHashes?: { countTokens: string; generation: string }; qualificationArm?: QualificationArm; systemPromptHash?: string }
  | { status: 'REJECTED'; code: 'REQUEST_EXISTS' }
  | { status: 'NOT_SENT'; dispatchCertainty?: 'NOT_SENT'; code: AiCapabilityError['code'] };
export type ProviderCapacityInspectionResult =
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
  provider: 'groq' | 'deepseek' | 'vibi' | 'openai-compatible';
  profile: ProviderProfile;
  capacityState: 'AVAILABLE' | 'WAIT_CAPACITY' | 'UNAVAILABLE';
  reason: string;
  retryAtMs?: number;
  waitDimension?: string;
};

export type CapabilityRouteEvaluation = {
  authorityActive: boolean;
  governanceRevision?: number;
  routes: EvaluatedCapabilityRoute[];
  anyAvailable: boolean;
  earliestWaitRetryAtMs?: number;
  earliestWaitDimension?: string;
};

export type ResearchV2StepSubmissionResult =
  | {
      kind: 'SETTLED';
      view: AiRequestView;
      provider: 'gemini' | 'groq' | 'deepseek' | 'vibi' | 'openai-compatible';
      model: string;
      tokenDetails?: { cachedTokens?: number; reasoningTokens?: number };
    }
  | { kind: 'WAIT_CAPACITY'; retryAtMs: number; dimension: string; intentConsumed: boolean }
  | { kind: 'REQUEST_TOO_LARGE'; maxFitTokens: number; reason: string }
  | { kind: 'BLOCKED_UNKNOWN'; requestId: string; reason: string }
  | { kind: 'FAILED'; reason: string };

export type AiUsageProjection = { attemptIds: string[]; reservedUsdMicros: string; actualUsdMicros: string;
  physicalPhases?: { attemptId: string; phase: 'COUNT_TOKENS' | 'GENERATE'; state: 'SENT' | 'UNKNOWN' }[];
  inputTokens?: number; outputTokens?: number; cachedTokens?: number; reasoningTokens?: number;
  costBasis?: 'REPORTED' | 'ESTIMATED' | 'MISSING'; accountingCertainty?: AiAccountingCertainty;
  generateOutcomeUnknown?: true;
  generateDispatchState: 'NOT_SENT' | 'SENT' | 'UNKNOWN'; dispatchCertainty: 'NOT_SENT' | 'SENT' | 'UNKNOWN'; providerFailure?: AiProviderFailureDiagnostic };

const HISTORICAL_GEMINI_ERROR_CATEGORIES = new Set<string>([
  'RATE_LIMIT_EXCEEDED', 'DAILY_QUOTA_EXCEEDED', 'QUOTA_EXCEEDED', 'BAD_REQUEST', 'PRECONDITION_FAILED', 'AUTH_FAILED',
  'TRANSIENT_SERVER_ERROR', 'RESPONSE_TOO_LARGE', 'LOCAL_DEADLINE_EXCEEDED', 'CALLER_ABORTED', 'TASK_LEASE_RENEWAL_FAILED',
  'OWNER_WRITER_RENEWAL_FAILED', 'TRANSPORT_FAILURE', 'MALFORMED_RESPONSE', 'REQUEST_LIMIT_EXCEEDED', 'UNKNOWN',
]);

function isOpenAiCompatibleFamilyProvider(provider: unknown): provider is 'groq' | 'deepseek' | 'vibi' | 'openai-compatible' {
  return provider === 'groq' || provider === 'deepseek' || provider === 'vibi' || provider === 'openai-compatible';
}

function providerOutcomeLabel(provider: unknown): string {
  switch (provider) {
    case 'deepseek': return 'DEEPSEEK';
    case 'vibi': return 'VIBI';
    case 'openai-compatible': return 'OPENAI_COMPATIBLE';
    default: return 'GROQ';
  }
}

function providerFailureDiagnostic(phase: unknown, outcome: unknown, provider: unknown): AiProviderFailureDiagnostic | undefined {
  if ((phase !== 'COUNT_TOKENS' && phase !== 'GENERATE') || typeof outcome !== 'string') return undefined;
  // Historical readback only for previously persisted Gemini records.
  if (provider === 'gemini' && phase === 'GENERATE' && ['GEMINI_PRE_DISPATCH_PROVIDER_HOLD', 'GEMINI_PRE_DISPATCH_DAILY_QUOTA_EXCEEDED'].includes(outcome)) {
    return { provider, phase, errorOrigin: 'PROVIDER', category: outcome.slice('GEMINI_PRE_DISPATCH_'.length) };
  }
  if (provider === 'openrouter' || provider === 'groq' || provider === 'deepseek' || provider === 'vibi' || provider === 'openai-compatible') {
    if (phase !== 'GENERATE') return undefined;
    const settledDiagnostic = outcome.startsWith('SETTLED|') && outcome.includes('|PROVIDER_FAILURE=MALFORMED_RESPONSE|')
      ? /(?:^|\|)DIAG=(FINISH_LENGTH|INVALID_UNIFIED_RESULT)(?:\||$)/u.exec(outcome)?.[1]
      : undefined;
    if (settledDiagnostic) {
      return { provider, phase, category: 'MALFORMED_RESPONSE', errorOrigin: 'VALIDATION',
        diagnostic: settledDiagnostic as AiProviderFailureDiagnosticCode };
    }
    const match = /^GENERATE_(OPENROUTER|GROQ|DEEPSEEK|VIBI|OPENAI_COMPATIBLE)_([A-Z_]+)_HTTP_(NONE|\d{3})/u.exec(outcome);
    const originValue = /(?:^|\|)ORIGIN=(PROVIDER|LOCAL_RUNTIME|NETWORK|ACCOUNTING|AUTHORIZATION|VALIDATION|UNKNOWN)(?:\||$)/u.exec(outcome)?.[1];
    const errorOrigin: AiProviderFailureDiagnostic['errorOrigin'] | undefined = originValue &&
      ['PROVIDER', 'LOCAL_RUNTIME', 'NETWORK', 'ACCOUNTING', 'AUTHORIZATION', 'VALIDATION', 'UNKNOWN'].includes(originValue)
      ? originValue as AiProviderFailureDiagnostic['errorOrigin'] : undefined;
    const allowed = ['BAD_REQUEST', 'PRECONDITION_FAILED', 'AUTH_FAILED', 'RATE_LIMIT_EXCEEDED', 'TRANSIENT_SERVER_ERROR',
      'RESPONSE_TOO_LARGE', 'LOCAL_DEADLINE_EXCEEDED', 'CALLER_ABORTED', 'TRANSPORT_FAILURE', 'MALFORMED_RESPONSE',
      'REQUEST_LIMIT_EXCEEDED', 'UNKNOWN'];
    const labelMatch = match?.[1]?.toLowerCase().replace(/_/gu, '-');
    if (!match || labelMatch !== provider || !allowed.includes(match[2]!) || !errorOrigin) return undefined;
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
  const category = detail.slice(0, separator);
  if (!HISTORICAL_GEMINI_ERROR_CATEGORIES.has(category)) return undefined;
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
type PersistedCapabilityOwner = { ownerId: string; requestId: string; requestHash?: string; revision: number; conversationRequestId?: string;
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
  return { actual, anomaly: details.reportedCostStatus === 'MALFORMED' || overrun
    || profile.freeTier === true && details.reportedCostStatus === 'REPORTED' && actual > 0n, overrun };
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
  if (error instanceof OpenAiCompatibleProviderError) {
    if (error.category === 'RATE_LIMIT_EXCEEDED') return 'QUOTA_EXCEEDED';
    if (error.category === 'BAD_REQUEST') {
      if (error.malformedDetail === 'TOOL_USE_FAILED' || error.malformedDetail === 'JSON_VALIDATION_FAILED') {
        return 'PROVIDER_RESPONSE_INVALID';
      }
      return 'INVALID_INPUT';
    }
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

  private async backgroundWorkerReady(generation: number): Promise<boolean> {
    if (this.backgroundReadinessProbes.size === 0) return new BackgroundWorkerReadiness().hasHealthyWorker(generation);
    try { return [...this.backgroundReadinessProbes].every(probe => probe()); }
    catch { return false; }
  }

  constructor(
    private readonly prisma: PrismaService,
    private readonly registry: AiProviderRegistry = new AiProviderRegistry(),
    @Optional() @Inject(AI_CLOCK) private readonly now: () => number = Date.now,
    @Optional() @Inject(QUALIFICATION_CALL_BUDGET) readonly qualificationBudget?: QualificationCallBudget,
    @Optional() @Inject(AI_QUALIFICATION_RUNTIME) readonly qualificationRuntime?: AiQualificationRuntimeConfig,
    @Optional() private readonly providerAdapter: OpenAiCompatibleProviderAdapter = new OpenAiCompatibleProviderAdapter(registry),
    @Optional() private readonly providerTransport: OpenAiCompatibleProviderTransport = new OpenAiCompatibleProviderTransport(),
    @Optional() private readonly governance?: AiGovernanceService,
    @Optional() private readonly agentAccounts?: AgentAccountClient,
    @Optional() private readonly contextOwner: RemoteOwnerClient = new RemoteOwnerClient(),
  ) {}

  private isCacheAvailable(): boolean {
    if (!process.env.CACHE_REDIS_URL?.trim()) return true;
    return Boolean(getCacheClient());
  }

  async onModuleInit(): Promise<void> {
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
            const currentCache = getCacheClient();
            if (!currentCache || !this.isCacheAvailable()) throw new Error('ADMISSION_UNAVAILABLE');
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
    const primary = routes.find((candidate) => candidate.enabled && candidate.configured);
    const backup = routes.find((candidate) => candidate.enabled && candidate.configured && candidate.provider !== primary?.provider);
    return backup && backup.enabled && backup.configured && backup.provider !== primary?.provider ? backup : undefined;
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
    const backup = await this.currentBackupServingProfile(parsed.data);
    if (backup && backupConsent?.accepted === true && backupConsent.profileVersion === backup.profileVersion
      && backupConsent.termsVersion === backup.termsVersion && this.canUseBackupAfterCapacity(resolution.state)
      && this.isCacheAvailable()) return;
    if (resolution.state === 'PROJECT_QUOTA_EXCEEDED' || resolution.state === 'GLOBAL_SPEND_SAFETY') {
      throw new AiCapabilityError('QUOTA_EXCEEDED');
    }
    throw new AiCapabilityError('UNAVAILABLE');
  }

  async getRuntimeCapabilities() {
    const authority = await this.authority();
    const authorityActive = authority?.state === 'ACTIVE';
    const workerRequiredCapabilities = new Set<AiCapability>(['companion-text', 'operator-decision', 'research-text']);
    const workerReady = authorityActive && await this.backgroundWorkerReady(authority.generation);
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
    return {
      providerDispatchEnabled: authorityActive && profiles.some((profile) => profile.enabled),
      capabilities: profiles.map(sanitizeCapabilityProfile),
    };
  }

  async getUnifiedRuntimeRoutes() {
    const authority = await this.authority();
    const authorityActive = authority?.state === 'ACTIVE';
    const bySlot = new Map<string, ProviderProfile>();
    for (const taskClass of UNIFIED_ROUTE_TASK_CLASSES) {
      for (const profile of this.registry.getUnifiedCandidates(taskClass, authorityActive, true)) {
        if (!routeSupportsUnified(profile) || !profile.canonicalRoute) continue;
        const previous = bySlot.get(profile.canonicalRoute.slot);
        if (previous && previous.routeVersion !== profile.routeVersion) throw new AiCapabilityError('UNAVAILABLE');
        bySlot.set(profile.canonicalRoute.slot, profile);
      }
    }

    return Promise.all([...bySlot.values()].map(async (profile) => {
      const route = profile.canonicalRoute!;
      let capacity: 'AVAILABLE' | 'DEGRADED' | 'UNAVAILABLE' | 'UNKNOWN' = 'UNKNOWN';
      if (authorityActive && profile.configured && profile.enabled && this.isCacheAvailable()) {
        try {
          const result = await this.inspectOpenAiCompatibleCapacity(this.prisma, profile, this.providerAccountPool(profile), 1);
          capacity = result.ok ? 'AVAILABLE' : result.kind === 'WAIT_CAPACITY' ? 'DEGRADED' : 'UNAVAILABLE';
        } catch {
          capacity = 'UNKNOWN';
        }
      }
      return {
        slot: route.slot,
        provider: route.processorId,
        model: route.model,
        configured: profile.configured,
        enabled: profile.enabled,
        health: 'UNKNOWN' as const,
        capacity,
      };
    }));
  }

  private providerAccountPool(profile: ProviderProfile): string {
    const pool = profile.accountAlias
      ? `account:${profile.accountAlias}`
      : `${profile.provider}:${profile.projectId}:${profile.model}`;
    return createHash('sha256').update(pool).digest('hex');
  }

  async evaluateCapabilityRoutes(
    capability: AiCapability,
    options?: { groqReservedTokens?: number; authoritySnapshot?: Authority | null },
  ): Promise<CapabilityRouteEvaluation> {
    const authority = options?.authoritySnapshot === undefined ? await this.authority() : options.authoritySnapshot;
    const authorityActive = authority?.state === 'ACTIVE';
    const governanceSnapshot = this.governance ? await this.governance.read() : undefined;
    const rawCandidates = await this.governedCandidates(capability, authorityActive, undefined, governanceSnapshot);
    const routes: EvaluatedCapabilityRoute[] = [];

    const completionProfiles = rawCandidates.filter(
      (profile) => profile.provider === 'groq' || profile.provider === 'deepseek' || profile.provider === 'vibi' || profile.provider === 'openai-compatible',
    );
    for (const candidateProfile of completionProfiles) {
      if (!candidateProfile?.configured || !candidateProfile.enabled || !authorityActive) continue;
      const provider = candidateProfile.provider as 'groq' | 'deepseek' | 'vibi' | 'openai-compatible';
      if (this.isCacheAvailable()) {
        const cap = await this.inspectOpenAiCompatibleCapacity(
          this.prisma,
          candidateProfile,
          this.providerAccountPool(candidateProfile),
          candidateProfile.limits ? options?.groqReservedTokens ?? 1 : 1,
        ).catch(() => ({ ok: false as const, kind: 'UNAVAILABLE' as const, reason: 'REDIS_UNAVAILABLE' as const }));
        if (cap.ok) {
          routes.push({ provider, profile: candidateProfile, capacityState: 'AVAILABLE', reason: 'READY' });
        } else if (cap.kind === 'WAIT_CAPACITY') {
          routes.push({
            provider,
            profile: candidateProfile,
            capacityState: 'WAIT_CAPACITY',
            reason: `${provider.toUpperCase()}_${cap.dimension}`,
            retryAtMs: cap.retryAtMs,
            waitDimension: cap.dimension,
          });
        } else {
          routes.push({
            provider,
            profile: candidateProfile,
            capacityState: 'UNAVAILABLE',
            reason: cap.kind === 'REQUEST_TOO_LARGE' ? 'REQUEST_TOO_LARGE' : cap.reason,
          });
        }
      } else {
        routes.push({ provider, profile: candidateProfile, capacityState: 'UNAVAILABLE', reason: 'REDIS_UNAVAILABLE' });
      }
    }

    const anyAvailable = routes.some((r) => r.capacityState === 'AVAILABLE');
    const waitRoutes = routes
      .filter((r) => r.capacityState === 'WAIT_CAPACITY' && typeof r.retryAtMs === 'number')
      .sort((a, b) => a.retryAtMs! - b.retryAtMs!);
    return {
      authorityActive,
      ...(governanceSnapshot ? { governanceRevision: governanceSnapshot.revision } : {}),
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
      if (!await this.backgroundWorkerReady(authority.generation)) {
        return { availabilityState: 'DEGRADED_CAPACITY', availabilityReason: 'WORKER_UNAVAILABLE' };
      }
      const evalResult = await this.evaluateCapabilityRoutes(capability, { authoritySnapshot: authority });
      if (evalResult.anyAvailable) {
        return { availabilityState: 'INFERENCE_READY', availabilityReason: 'READY' };
      }
      if (evalResult.routes.some((r) => r.capacityState === 'WAIT_CAPACITY')) {
        return { availabilityState: 'DEGRADED_CAPACITY', availabilityReason: 'POOL_CAPACITY_UNAVAILABLE' };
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
      const countTokensBody = prepared.providerRequest.countTokensBody ?? '';
      return { status: 'PREPARED', dispatchCertainty: 'NOT_SENT', requestId: prepared.request.requestId, purpose: prepared.request.purpose,
        resource: prepared.request.resource, profileVersion: prepared.profile.profileVersion, model: prepared.profile.model,
        requestBytes: { countTokens: Buffer.byteLength(countTokensBody, 'utf8'),
          generation: Buffer.byteLength(prepared.providerRequest.generationBody, 'utf8') },
        requestHashes: {
          countTokens: createHash('sha256').update(countTokensBody, 'utf8').digest('hex'),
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
    researchFence?: ResearchDispatchFence,
  ): Promise<AiRequestView> {
    return this.submitWithProvider(callerService, rawRequest, scopes, signal, 'default', researchFence);
  }

  private unifiedSourceRevalidation?: UnifiedSourceRevalidation;
  registerUnifiedSourceRevalidation(validate: UnifiedSourceRevalidation) {
    if (this.unifiedSourceRevalidation) throw new Error('UNIFIED_SOURCE_VALIDATOR_ALREADY_REGISTERED');
    this.unifiedSourceRevalidation = validate;
  }

  private currentUnifiedRouteProfiles(authorityActive:boolean) {
    const bySlot=new Map<string,ProviderProfile>();
    for(const taskClass of UNIFIED_ROUTE_TASK_CLASSES) for(const profile of this.registry.getUnifiedCandidates(taskClass,authorityActive)) {
      if(routeSupportsUnified(profile)&&profile.canonicalRoute) {
        const prior=bySlot.get(profile.canonicalRoute.slot);
        if(prior&&prior.routeVersion!==profile.routeVersion) throw new AiCapabilityError('UNAVAILABLE');
        bySlot.set(profile.canonicalRoute.slot,profile);
      }
    }
    return [...bySlot.values()];
  }

  async assertUnifiedConsentCurrent(consent: Pick<UnifiedDisclosure,'profileVersion'|'termsVersion'> & {routeSet?:AiProviderRouteSetConsentV1}, taskClass: TaskClass = 'GROUNDED_CHAT') {
    const authority = await this.authority();
    const profiles = this.registry.getUnifiedCandidates(taskClass,authority?.state === 'ACTIVE');
    if (!profiles.length) throw new AiCapabilityError('UNAVAILABLE');
    if(consent.routeSet) {
      const allRoutes=this.currentUnifiedRouteProfiles(authority?.state==='ACTIVE');
      const current=unifiedRouteSetDisclosure(allRoutes);
      if(!isCurrentAiProviderRouteSetConsent(consent.routeSet)||consent.profileVersion!==current.profileVersion
        ||consent.termsVersion!==current.termsVersion||serviceBodyHash(consent.routeSet)!==serviceBodyHash(current.routeSet)
        ||!profiles.some(profile=>profile.canonicalRoute&&routeSupportsUnified(profile)
          &&consent.routeSet!.approvedRoutes.some(binding=>binding.slot===profile.canonicalRoute!.slot
            &&binding.providerId===profile.canonicalRoute!.processorId&&binding.modelId===profile.canonicalRoute!.model
            &&binding.profileVersion===profile.profileVersion&&binding.termsVersion===profile.termsVersion
            &&binding.purposes.includes(taskPurpose(taskClass))&&binding.dataClasses.includes('GENERAL')
            &&profile.canonicalRoute!.dataClasses.includes('GENERAL')))) {
        throw new AiCapabilityError('CONSENT_STALE',undefined,current);
      }
      return current;
    }
    const match = profiles.find(p => routeSupportsUnified(p) && p.profileVersion === consent.profileVersion && p.termsVersion === consent.termsVersion);
    if (!match) throw new AiCapabilityError('CONSENT_STALE',undefined,unifiedRouteSetDisclosure(this.currentUnifiedRouteProfiles(authority?.state==='ACTIVE')));
    return unifiedDisclosure(match);
  }

  async getUnifiedConsentProfile(requirements: TaskClass | TaskRequirementsV1 = 'GROUNDED_CHAT'):Promise<UnifiedConsentProfile> {
    const authority = await this.authority();
    const taskClass = typeof requirements === 'string' ? requirements : requirements.taskClass;
    const profiles = this.registry.getUnifiedCandidates(taskClass,authority?.state === 'ACTIVE');
    const routeProfiles=profiles.filter(routeSupportsUnified);
    if (!routeProfiles.length) throw new AiCapabilityError('UNAVAILABLE');
    const consentProfile=unifiedRouteSetDisclosure(this.currentUnifiedRouteProfiles(authority?.state==='ACTIVE'));
    let waiting = false;
    for (const profile of routeProfiles) {
      if (typeof requirements === 'string') return consentProfile;
      if (!profile.canonicalRoute || !routeMeetsRequirements(profile.canonicalRoute,requirements)
        || !(Date.parse(requirements.deadlineAt) > this.now())) continue;
      const capacity = await this.inspectOpenAiCompatibleCapacity(this.prisma,profile,this.providerAccountPool(profile),
        requirements.inputTokens + requirements.maxOutputTokens);
      if (capacity.ok) return consentProfile;
      if (capacity.kind === 'WAIT_CAPACITY') waiting = true;
    }
    throw new AiCapabilityError(waiting ? 'CAPACITY_WAIT' : 'CAPABILITY_UNAVAILABLE');
  }

  async submitUnifiedInference(callerService: string, raw: AiInferenceIntentV1, scopes: readonly string[], signal?: AbortSignal,
    childFence?: UnifiedChildExecutionFence): Promise<AiRequestView> {
    if (callerService !== 'ai-service' || !scopes.includes('ai:companion:use')) throw new AiCapabilityError('FORBIDDEN');
    const parsed = aiInferenceIntentV1Schema.safeParse(raw);
    if (!parsed.success) throw new AiCapabilityError('INVALID_INPUT');
    const intent = parsed.data;
    if (this.qualificationRuntime || this.qualificationBudget || browserLiveSession()
      || process.env.NEXEDU_AGENT_OWNER_CREATE_GRANT_JSON || resolveAiProcessRole() === 'dispatcher') throw new AiCapabilityError('FORBIDDEN');
    const payloadHash = serviceBodyHash(intent);
    const prior = await this.findRequest(callerService,intent.requestId);
    const authority = await this.authority();
    if (!authority || authority.state !== 'ACTIVE') throw new AiCapabilityError('UNAVAILABLE');
    const request: AiCapabilityRequest = {requestId:intent.requestId,purpose:'companion-text',resource:{kind:'UNIFIED_RUN',id:intent.runId,revision:intent.runRevision},
      provenance:{source:'SYSTEM',actorId:intent.ownerId,conversationId:intent.conversationId},inputHash:payloadHash,
      inputSchema:intent.outputSchemaRef,dataPolicy:intent.dataClass ?? 'GENERAL',consent:intent.consent,input:intent,
      options:{maxOutputTokens:intent.maxOutputTokens},deadlineAt:intent.deadlineAt};
    await this.assertActorAccess(request);
    if (prior && prior.inputHash !== payloadHash) throw new AiCapabilityError('REQUEST_MISMATCH');
    await this.assertUnifiedBinding(this.prisma,intent,authority.generation,Boolean(prior),childFence);
    if (prior) return this.replay(prior,payloadHash);
    await this.assertGovernanceEnabled('companion-text');
    if (signal?.aborted || !this.isCacheAvailable() || this.now() >= Date.parse(intent.deadlineAt)) throw new AiCapabilityError('UNAVAILABLE');
    const routes = this.registry.getUnifiedCandidates(intent.taskClass,true);
    if (!routes.length) throw new AiCapabilityError('UNAVAILABLE');
    const ready: {profile:ProviderProfile;prepared:PreparedProviderRequest}[] = [];
    let waiting = false;
    for (const profile of routes) {
      let prepared: PreparedProviderRequest;
      try { prepared = this.providerAdapter.prepareUnifiedForAdmission(request,profile); }
      catch (e) { if (e instanceof AiProviderInputError) continue; throw e; }
      prepared.unifiedChildFence = childFence;
      const tokens = prepared.inputEstimateTokens!;
      const main = intent.purpose === 'MAIN';
      const outputLimit = main ? AI_UNIFIED_LIMITS.mainOutputTokens
        : intent.outputSchemaRef === 'ai.analysis.result.v3' ? AI_UNIFIED_LIMITS.analystOutputTokens
          : AI_UNIFIED_LIMITS.childOutputTokens;
      if (tokens > (main ? AI_UNIFIED_LIMITS.mainInputTokens : AI_UNIFIED_LIMITS.childInputTokens)
        || prepared.maxOutputTokens > outputLimit
        || intent.outputSchemaRef === 'ai.analysis.result.v3' && prepared.maxOutputTokens !== intent.maxOutputTokens) continue;
      const capacity = await this.inspectOpenAiCompatibleCapacity(this.prisma,profile,this.providerAccountPool(profile),tokens + prepared.maxOutputTokens);
      if (capacity.ok) ready.push({profile,prepared});
      else if (capacity.kind === 'WAIT_CAPACITY') waiting = true;
    }
    if (!ready.length) throw new AiCapabilityError(waiting ? 'CAPACITY_WAIT' : 'CAPABILITY_UNAVAILABLE');
    const consented = ready.filter(({profile}) => intent.consent.routeSet
      ? Boolean(profile.canonicalRoute&&intent.consent.routeSet.approvedRoutes.some(binding=>binding.slot===profile.canonicalRoute!.slot
        &&binding.providerId===profile.canonicalRoute!.processorId&&binding.modelId===profile.canonicalRoute!.model
        &&binding.profileVersion===profile.profileVersion&&binding.termsVersion===profile.termsVersion
        &&binding.purposes.includes(intent.purpose)&&binding.dataClasses.includes(intent.dataClass ?? 'GENERAL')
        &&profile.canonicalRoute!.dataClasses.includes(intent.dataClass ?? 'GENERAL')))
      : profile.profileVersion === intent.consent.profileVersion && profile.termsVersion === intent.consent.termsVersion
        &&profile.canonicalRoute?.dataClasses.includes(intent.dataClass ?? 'GENERAL'));
    const selected = consented[0];
    if (!selected) throw new AiCapabilityError('CONSENT_STALE',undefined,intent.consent.routeSet
      ? unifiedRouteSetDisclosure(this.currentUnifiedRouteProfiles(true)) : unifiedDisclosure(ready[0]!.profile));
    const actorHash = createHash('sha256').update(intent.ownerId).digest('hex');
    const now = this.now();
    const row = await this.createRequest(callerService,request,payloadHash,selected.profile,authority,new Date(now),actorHash,[]);
    if (!row.created) return this.replay(row.request,payloadHash);
    const deadlineAt = Date.parse(intent.deadlineAt);
    const result = await this.dispatch(row.request,request,selected.profile,selected.prepared,authority,
      Math.min(deadlineAt,now + selected.profile.timeoutMs),signal);
    const alternate = consented[1];
    return alternate && result.status === 'FAILED'
      ? this.tryLinkedFailover(row.request,request,result,[alternate.profile],authority,deadlineAt,signal,undefined,childFence) : result;
  }

  private async assertUnifiedBinding(db: Prisma.TransactionClient, intent: AiInferenceIntentV1, generation: number, readback = false,
    childFence?: UnifiedChildExecutionFence) {
    const step = await db.aiRunStepReservation.findUnique({where:{runId_logicalStepId:{runId:intent.runId,logicalStepId:intent.logicalStepId}},
      include:{run:{include:{session:true}},child:true}});
    const run = step?.run;
    const now = this.now();
    if (!step || !run || step.requestHash !== serviceBodyHash(intent) || step.providerRequestId !== intent.requestId
      || run.ownerId !== intent.ownerId || run.conversationId !== intent.conversationId || run.contextHash !== intent.contextHash
      || run.engineVersion !== 'UNIFIED_V1' || run.tombstonedAt || run.payloadExpiresAt.getTime() <= now) throw new AiCapabilityError('FORBIDDEN');
    const convo = await db.learningCompanionConversation.findUnique({where:{id:intent.conversationId},select:{
      ownerId:true,engineVersion:true,status:true,profileVersion:true,termsVersion:true,payloadExpiresAt:true}});
    if(intent.consent.routeSet) {
      const current=unifiedRouteSetDisclosure(this.currentUnifiedRouteProfiles(true));
      const exactCandidate=this.registry.getUnifiedCandidates(intent.taskClass,true).some(profile=>profile.canonicalRoute
        &&intent.consent.routeSet!.approvedRoutes.some(binding=>binding.slot===profile.canonicalRoute!.slot
          &&binding.providerId===profile.canonicalRoute!.processorId&&binding.modelId===profile.canonicalRoute!.model
          &&binding.profileVersion===profile.profileVersion&&binding.termsVersion===profile.termsVersion
          &&binding.purposes.includes(intent.purpose)&&binding.dataClasses.includes(intent.dataClass ?? 'GENERAL')
          &&profile.canonicalRoute!.dataClasses.includes(intent.dataClass ?? 'GENERAL')));
      if(!isCurrentAiProviderRouteSetConsent(intent.consent.routeSet)||serviceBodyHash(intent.consent.routeSet)!==serviceBodyHash(current.routeSet)
        ||intent.consent.profileVersion!==current.profileVersion||intent.consent.termsVersion!==current.termsVersion||!exactCandidate) {
        throw new AiCapabilityError('CONSENT_STALE',undefined,current);
      }
    }
    if (!convo || convo.ownerId !== intent.ownerId || convo.engineVersion !== 'UNIFIED_V1' || convo.status !== 'ACTIVE'
      || convo.payloadExpiresAt.getTime() <= now || convo.profileVersion !== intent.consent.profileVersion || convo.termsVersion !== intent.consent.termsVersion
      || run.profileVersion !== convo.profileVersion || run.termsVersion !== convo.termsVersion) throw new AiCapabilityError('CONSENT_STALE');
    if (readback) return;
    const dev = developmentSession();
    if (dev && (!dev.definition.operational || !dev.allows(intent.ownerId,now,'COMPANION'))) throw new AiCapabilityError('FORBIDDEN');
    const packet = aiContextPacketV1Schema.safeParse(run.contextPacket);
    if (!packet.success || packet.data.runId !== run.id || packet.data.packetHash !== run.contextHash || packet.data.ownerId !== run.ownerId
      || packet.data.conversationId !== run.conversationId || packet.data.turnId !== run.turnId || packet.data.goalHash !== run.goalHash
      || (packet.data.dataClass ?? 'GENERAL') !== (intent.dataClass ?? 'GENERAL')
      || packet.data.policyVersion !== run.policyVersion || packet.data.consentRevision !== run.consentRevision
      || packet.data.profileVersion !== run.profileVersion || packet.data.termsVersion !== run.termsVersion
      || Date.parse(packet.data.expiresAt) <= now || packet.data.passages.some(p => p.rights.exportScope !== 'APPROVED'
        || p.rights.accessScope !== 'PUBLIC')) throw new AiCapabilityError('FORBIDDEN');
    const {packetHash,...contents} = packet.data;
    if (serviceBodyHash(contents) !== packetHash) throw new AiCapabilityError('FORBIDDEN');
    const maxDeadlineMs = step.child && childFence && intent.logicalStepId === 'study-child'
      ? step.child.deadlineAt.getTime()
      : run.deadlineAt.getTime();
    if (run.status !== 'RUNNING' || run.writerGeneration !== generation || run.revision !== intent.runRevision || run.workflowEpoch !== intent.workflowEpoch
      || step.generateCount !== 1 || step.status !== 'RESERVED' || run.reservedGenerates < 1 || run.reservedGenerates + run.usedGenerates > run.maxGenerates
      || maxDeadlineMs < Date.parse(intent.deadlineAt) || now >= Date.parse(intent.deadlineAt)) throw new AiCapabilityError('FORBIDDEN');
    const session = run.session;
    if (run.sessionId && (!session || session.status !== 'ACTIVE' || session.tombstonedAt || session.payloadExpiresAt.getTime() <= now
      || session.revision !== run.sessionRevision || session.stage !== run.sessionStage || session.sourcePacketHash !== run.sourcePacketHash
      || session.ownerId !== run.ownerId || session.conversationId !== run.conversationId || session.consentRevision !== run.consentRevision
      || session.termsVersion !== run.termsVersion || session.profileVersion !== run.profileVersion || session.policyVersion !== run.policyVersion
      || session.reservedGenerates < 1 || session.reservedGenerates + session.usedGenerates > session.maxGenerates)) throw new AiCapabilityError('FORBIDDEN');
    const child = step.child;
    if (child || childFence || run.purpose !== intent.purpose) {
      if (!child || !childFence || child.id !== childFence.taskId || child.revision !== childFence.revision
        || child.workflowEpoch !== childFence.workflowEpoch || child.leaseToken !== childFence.leaseToken
        || child.purpose !== intent.purpose || child.status !== 'RUNNING' || child.tombstonedAt || child.parentRunId !== run.id
        || child.ownerId !== run.ownerId || child.conversationId !== run.conversationId || child.parentEpoch !== run.workflowEpoch
        || child.contextHash !== intent.contextHash || child.profileVersion !== run.profileVersion || child.writerGeneration !== generation
        || child.deadlineAt.getTime() <= now || child.payloadExpiresAt.getTime() <= now || !child.leaseUntil || child.leaseUntil.getTime() <= now) throw new AiCapabilityError('FORBIDDEN');
    }
    return packet.data;
  }

  async submitQualificationBenchmarkCase(rawRequest: AiCapabilityRequest, model: string, signal?: AbortSignal): Promise<AiRequestView> {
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
    if (!authority || authority.state !== 'ACTIVE' || !this.isCacheAvailable()) throw new AiCapabilityError('UNAVAILABLE');
    const base = this.registry.getCapabilityProfile(request.purpose, true);
    const qualificationProfile = loadGroqProfile(base, model, true, 'QUALIFICATION_ONLY');
    if (!qualificationProfile) throw new AiCapabilityError('UNAVAILABLE');
    const profile = researchPriceCheck ? { ...qualificationProfile, maxInputTokens: grant.maxInputTokensPerCall,
      maxOutputTokens: grant.maxOutputTokensPerCall } : qualificationProfile;
    const prepared = researchPriceCheck ? this.providerAdapter.prepare(request, profile)
      : this.providerAdapter.prepareGroqQualification(profile, groqQualificationInput.parse(request.input), request.options.maxOutputTokens);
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
    if (!authority || authority.state !== 'ACTIVE' || !this.isCacheAvailable()) throw new AiCapabilityError('UNAVAILABLE');
    const profile = loadVibiQualificationProfile(this.registry.getCapabilityProfile(request.purpose, true), model, grant.definition);
    if (!profile || request.options.maxOutputTokens > profile.maxOutputTokens) throw new AiCapabilityError('UNAVAILABLE');
    const prepared = this.providerAdapter.prepare(request, profile);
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
    researchFence?: ResearchDispatchFence,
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
    const { request, payloadHash, authority, profile, providerRequest, actorHash, qualificationExpiresAt, skippedCandidates, prior, demo, study } = capability;
    if (prior) return this.replay(prior, payloadHash);
    if (!authority || !profile) throw new AiCapabilityError('UNAVAILABLE');
    const now = new Date(this.now());
    const row = await this.createRequest(callerService, request, payloadHash, profile, authority, now, actorHash, skippedCandidates, undefined, demo, study);
    if (!row.created) return this.replay(row.request, payloadHash);
    if (study && !(await checkResearchStudyCaptureSink())) return this.finishWithoutDispatch(row.request, 'FAILED', 'POLICY_DENIED');
    if (Date.parse(request.deadlineAt) <= now.getTime()) return this.finishWithoutDispatch(row.request, 'FAILED', 'EXPIRED');
    if (!profile.enabled || !providerRequest) {
      const reason: AiRequestReason = request.purpose === 'draft-assistance' || request.dataPolicy !== 'GENERAL' ? 'POLICY_DENIED'
        : profile.configured ? 'POLICY_DENIED' : 'UNAVAILABLE';
      return this.finishWithoutDispatch(row.request, 'FAILED', reason);
    }
    const deadlineAt = Math.min(Date.parse(request.deadlineAt), now.getTime() + profile.timeoutMs,
      qualificationExpiresAt ?? Number.MAX_SAFE_INTEGER);
    if (deadlineAt <= this.now()) return this.finishWithoutDispatch(row.request, 'FAILED', 'EXPIRED');
    try {
      let result = await this.dispatch(row.request, request, profile, providerRequest, authority, deadlineAt, signal, researchFence);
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
    if (request.resource?.kind === 'UNIFIED_RUN') throw new AiCapabilityError('FORBIDDEN');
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
    if (request.routingQualificationV1) {
      throw new AiCapabilityError('FORBIDDEN');
    }
    if (request.purpose === 'companion-text' && request.resource?.kind === 'COMPANION_TURN') {
      persistedOwner = await this.persistedCapabilityOwner(request);
      qualificationActorId = persistedOwner?.ownerId;
      if (!qualificationActorId) throw new AiCapabilityError('FORBIDDEN');
    }
    if (request.purpose === 'operator-decision' && request.resource?.kind === 'OPERATOR_TASK') {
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
      const courseMetadata = callerService === 'course-service'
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
        // Operational serving authorization comes from the current persisted owner and
        // active account status. Evaluation sessions remain bounded by their explicit time/budget envelope.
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
      projectStartIndex: 0 } : undefined;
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
    const backupRoute = provider === 'backup';
    const filterPinned = (pool: ProviderProfile[]): ProviderProfile[] => {
      const dialoguePool = pool.filter(inDialogue);
      const pinnedScope = browser?.definition;
      const pinned = runtimeManifest?.pinnedRoute ?? (pinnedScope
        ? request.purpose === 'companion-text' ? pinnedScope.companion : pinnedScope.operator : undefined);
      if (browser && !pinned) throw new AiCapabilityError('FORBIDDEN');
      let scopedPool: ProviderProfile[];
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
      if (request.options.preferredModel && !study) {
        const preferredPool = scopedPool.filter(candidate => candidate.model === request.options.preferredModel);
        if (preferredPool.length === 0) throw new AiCapabilityError('FORBIDDEN');
        return preferredPool;
      }
      return scopedPool;
    };
    const candidates = backupRoute
      ? [await this.currentBackupServingProfile(request.purpose, request.operation)].filter((profile): profile is ProviderProfile => profile !== undefined)
      : filterPinned(await this.governedCandidates(request.purpose, true, request.operation));
    if (backupRoute) {
      const profile = candidates[0];
      if (!profile || !devSession?.definition.operational || !persistedOwner || callerService !== 'ai-service'
        || browser || demo || study || runtimeManifest || !this.isCacheAvailable()) throw new AiCapabilityError('UNAVAILABLE');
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
    const resolution = backupRoute
      ? { profile: candidates[0]!, state: candidates[0]!.enabled ? 'AVAILABLE' as const : 'COMMON_UNAVAILABLE' as const, candidates: [] }
      : await this.resolveCapabilityProfile(request.purpose, true, candidates, 0, authority);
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
      if (statelessBackup && (this.canUseBackupAfterCapacity(resolution.state) || resolution.state === 'PROJECT_UNAVAILABLE') && this.isCacheAvailable()) {
        selectedProfile = statelessBackup;
      } else {
        throw new AiCapabilityError(resolution.state === 'PROJECT_QUOTA_EXCEEDED' || resolution.state === 'GLOBAL_SPEND_SAFETY'
          ? 'QUOTA_EXCEEDED' : 'UNAVAILABLE');
      }
    }
    const profile = selectedProfile;
    if (forDispatch) await this.assertActorAccess(request, profile);
    if (pinDialogue) {
      if (!inDialogue(profile)) throw new AiCapabilityError('FORBIDDEN');
      this.qualificationOperatorProfile = profileIdentity(profile);
    }
    if ((demo || study) && !profile.freeTier) {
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
    const routeConsentMatches = request.consent.profileVersion === profile.profileVersion && request.consent.termsVersion === profile.termsVersion;
    const backupConsentMatches = backupRoute && request.backupConsent?.profileVersion === profile.profileVersion
      && request.backupConsent.termsVersion === profile.termsVersion;
    if (!routeConsentMatches && !backupConsentMatches) {
      throw new AiCapabilityError('CONSENT_STALE');
    }
    if (profile.enabled) {
      if (!isOpenAiCompatibleFamilyProvider(profile.provider)) {
        throw new AiCapabilityError('UNAVAILABLE');
      }
      const arm = this.qualificationRuntime?.manifest.qualificationArm;
      const maxDecisionOutputTokens = this.qualificationRuntime?.manifest.maxDecisionOutputTokens
        ?? this.qualificationBudget?.limits.maxDecisionOutputTokens;
      const qualificationOptions = arm !== undefined || maxDecisionOutputTokens !== undefined
        ? { ...(arm !== undefined ? { qualificationArm: arm } : {}),
            ...(maxDecisionOutputTokens !== undefined ? { maxOutputTokens: maxDecisionOutputTokens } : {}) }
        : undefined;
      try { prepared = this.providerAdapter.prepare(request, profile, qualificationOptions); }
      catch (error) {
        if (error instanceof AiProviderInputError) throw new AiCapabilityError(error.code === 'POLICY_DENIED' ? 'FORBIDDEN' : 'INVALID_INPUT');
        throw new AiCapabilityError('INVALID_INPUT');
      }
    }
    const effectiveQualExpiresAt = Math.min(
      demo?.expiresAt ?? Number.MAX_SAFE_INTEGER,
      study?.grant.expiresAt ?? Number.MAX_SAFE_INTEGER,
      runtimeDeadlineMs ?? Number.MAX_SAFE_INTEGER,
      browser?.expiresAt ?? Number.MAX_SAFE_INTEGER,
      devSession?.definition.expiresAt ? devSession.expiresAt : Number.MAX_SAFE_INTEGER,
    );
    const linkedFailover = linkedFailoverAllowed && isOpenAiCompatibleFamilyProvider(profile.provider) && Boolean(statelessBackup);
    const failoverCandidates: ProviderProfile[] = [];
    if (linkedFailover && profile.enabled && statelessBackup && statelessBackup.provider !== profile.provider
      && (request.consent.profileVersion === statelessBackup.profileVersion && request.consent.termsVersion === statelessBackup.termsVersion
        || request.backupConsent?.accepted === true && request.backupConsent.profileVersion === statelessBackup.profileVersion
          && request.backupConsent.termsVersion === statelessBackup.termsVersion)) {
      failoverCandidates.push(statelessBackup);
    }
    return { request, payloadHash, authority, profile, ...(prepared ? { providerRequest: prepared } : {}), actorHash, demo, study,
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
    const routes = await this.governedCandidates(request.purpose, true, request.operation);
    const primary = routes.find(candidate => candidate.enabled && candidate.configured);
    const backup = await this.currentBackupServingProfile(request.purpose, request.operation, routes);
    if (caller !== 'ai-service' || owner.status !== 'RUNNING' || !request.backupConsent || grant?.accepted !== true
      || grant.profileVersion !== request.backupConsent.profileVersion || grant.termsVersion !== request.backupConsent.termsVersion
      || request.resource?.revision !== owner.revision || !claim.success || !backup || claim.data.activeProvider !== backup.provider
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
    if (source?.provider !== primary?.provider || !['FAILED', 'UNKNOWN'].includes(source.status) || source.capability !== request.purpose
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
        if (!claim.success || !eligibleSource || !sourceRow || !isOpenAiCompatibleFamilyProvider(sourceRow.provider)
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
        select: { ownerId: true, requestId: true, requestHash: true, revision: true, acceptedAt: true, status: true, usageJournal: true, input: true,
          conversationId: true, sourcePolicyVersion: true, profileVersion: true, termsVersion: true },
      });
      if (task?.ownerId && (!request.provenance.actorId || request.provenance.actorId === task.ownerId)) {
        return {
          ownerId: task.ownerId,
          requestId: task.requestId,
          requestHash: task.requestHash,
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
    const providerFailure = perRequest.at(-1)!.filter((attempt) =>
      attempt.dispatchState === 'UNKNOWN'
      || attempt.dispatchState === 'NOT_SENT' && typeof attempt.outcome === 'string' && attempt.outcome.startsWith('GEMINI_PRE_DISPATCH_')
      || (attempt.dispatchState === 'SETTLED' && typeof attempt.outcome === 'string'
        && (attempt.outcome.startsWith('GENERATE_') || attempt.outcome.startsWith('SETTLED|')
          && attempt.outcome.includes('|PROVIDER_FAILURE=MALFORMED_RESPONSE|'))))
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
    const hasCostProvenance = terminal.provider === 'vibi' || terminal.provider === 'deepseek' || terminal.provider === 'openai-compatible';
    const lastGenerateOutcome = perRequest.at(-1)!.filter(attempt => attempt.phase === 'GENERATE').at(-1)?.outcome ?? '';
    const completionOutcome = hasCostProvenance ? lastGenerateOutcome : '';
    const costBasis = /\|COST=(REPORTED|ESTIMATED)(?:\||$)/u.exec(completionOutcome)?.[1];
    const rawAccountingCertainty = /(?:^|\|)ACCOUNTING=(ZERO_NOT_DISPATCHED|REPORTED|ESTIMATED|UNREPORTED_NONZERO_POSSIBLE|UNREPORTED_CONSERVATIVE_HOLD|MALFORMED)(?:\||$)/u
      .exec(lastGenerateOutcome)?.[1] as AiAccountingCertainty | undefined;
    const cachedTokens = /\|CACHED=(\d+)(?:\||$)/u.exec(lastGenerateOutcome)?.[1];
    const reasoningTokens = /\|REASONING=(\d+)(?:\||$)/u.exec(lastGenerateOutcome)?.[1];
    return { attemptIds: attempts.map((attempt) => attempt.attemptId), physicalPhases, reservedUsdMicros: reserved.toString(),
      actualUsdMicros: actual.toString(),
      ...(hasCostProvenance ? { costBasis: costBasis === 'REPORTED' || costBasis === 'ESTIMATED' ? costBasis : 'MISSING' } : {}),
      ...(rawAccountingCertainty ? { accountingCertainty: rawAccountingCertainty } : {}),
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
        const feature = !linked && this.governanceFeature(request.purpose, request.operation);
        if (feature && this.governance) {
          await lockAiGovernanceRevision(tx);
          try {
            await this.governance.assertEnabled(feature, tx as unknown as Pick<PrismaService, 'aiGovernanceConfig'>);
          } catch (error) {
            throw new AiCapabilityError((error as { code?: string }).code === 'AI_FEATURE_DISABLED' ? 'AI_FEATURE_DISABLED' : 'UNAVAILABLE');
          }
        }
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
        const operational = developmentSession()?.definition;
        const completionSnapshotBase = isOpenAiCompatibleFamilyProvider(profile.provider) ? {
          version: 1, provider: profile.provider, accountAlias: profile.accountAlias, model: profile.model,
          profileVersion: profile.profileVersion, termsVersion: profile.termsVersion,
          ...(profile.canonicalRoute ? {resolvedRoute:profile.canonicalRoute,runId:request.resource!.id,
            logicalStepId:String(request.input.logicalStepId),invocationPurpose:String(request.input.purpose)} : {}),
          ...(profile.provider === 'deepseek' || profile.provider === 'openai-compatible'
            ? {
                logicalModelId: profile.logicalModelId,
                gatewayId: profile.gatewayId,
                protocol: 'OPENAI_CHAT_COMPLETIONS',
                routeVersion: profile.routeVersion,
              }
            : {}),
          ...(callerService === GROQ_QUALIFICATION_CALLER ? { qualificationCampaignId: this.qualificationRuntime?.manifest.groqBenchmark?.campaignId } : {}),
          ...(vibiGrant ? { vibiQualificationGrantId: vibiGrant.definition.grantId, vibiQualificationGrantHash: serviceBodyHash(vibiGrant),
            routeVersion: profile.routeVersion } : {}),
          ...(vibiResearch ? { vibiResearchGrantHash: vibiResearch.grantHash, routeVersion: profile.routeVersion } : {}),
        } : undefined;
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
          callerService, requestId: request.requestId, inputHash: payloadHash, capability: request.purpose,
          purpose: profile.canonicalRoute ? String(request.input.purpose) : request.purpose,
          profileVersion: profile.profileVersion, ownerResourceRef: safeResourceRef(request.resource, actorHash), policyVersion: profile.policyVersion,
          provider: profile.enabled ? profile.provider : null, projectId: profile.enabled ? profile.projectId : null,
          model: profile.enabled ? profile.model : null, deadlineAt: new Date(request.deadlineAt), status: 'ADMITTED',
          dispatchGeneration: authority.generation, createdAt: now,
          ...(routingSnapshot ? { routingSnapshot } : {}),
        } });
      });
      return { created: true, request: created };
    } catch (error) {
      if ((error as { code?: string }).code === 'AI_FEATURE_DISABLED') throw error;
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
    await this.assertActorAccess(request, profile);
    if (!isOpenAiCompatibleFamilyProvider(profile.provider)) {
      return this.finishWithoutDispatch(row, 'FAILED', 'UNAVAILABLE');
    }
    return this.dispatchOpenAiCompatible(row, request, profile, prepared, authority, deadlineAt, signal, researchFence);
  }

  private async dispatchOpenAiCompatible(row: any, request: AiCapabilityRequest, profile: ProviderProfile, prepared: PreparedProviderRequest,
    authority: Authority, deadlineAt: number, signal?: AbortSignal,
    researchFence?: { taskId: string; workflowEpoch: number; leaseToken: number; inferenceWorkflowEpoch?: number }): Promise<AiRequestView> {
    const providerDeadlineAt = deadlineAt - PROVIDER_SETTLEMENT_RESERVE_MS;
    const vibi = profile.provider === 'vibi';
    const deepseekServing = profile.provider === 'deepseek' && profile.eligibilityState === 'ENABLED';
    const providerLabel = providerOutcomeLabel(profile.provider);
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
      || (vibi || qualifyingDeepSeek || Boolean(profile.canonicalRoute)) && usage.outputTokens > prepared.maxOutputTokens;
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
      console.warn('[AiCapabilityService] Provider budget reservation unavailable', {
        requestId: row.requestId, provider: profile.provider,
        errorName: error instanceof Error && ['Error', 'TypeError', 'RangeError', 'AiCapabilityError', 'BudgetLimitError',
          'PrismaClientKnownRequestError', 'PrismaClientUnknownRequestError', 'PrismaClientInitializationError'].includes(error.name)
          ? error.name : 'Error',
        errorCode: isRecord(error) && typeof error.code === 'string' && /^[A-Z0-9_]{1,32}$/u.test(error.code)
          ? error.code : undefined,
      });
      qualificationBudget?.release(request, 'GENERATE', meteredProvider);
      await this.updateAttempt(row, attempt, authority.generation, 'NOT_SENT', { outcome: 'BUDGET_UNAVAILABLE' }, false);
      return this.finishWithoutDispatch(row, 'FAILED', error instanceof BudgetLimitError ? 'QUOTA_EXCEEDED' : 'UNAVAILABLE');
    }
    const isFreeTierZeroCost = profile.freeTier === true;
    const accountPool = this.providerAccountPool(profile);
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
    let dispatchStage = 'PREPARE';
    let responseReceived = false;
    let costAnomalySeen = false;
    try {
      generated = await this.providerTransport.generate(profile, prepared.generationBody, providerDeadlineAt, signal, async () => {
        qualificationBudget?.assertReserved(request, 'GENERATE', meteredProvider);
        const canWait = (profile.limits || profile.tokensPerDay !== undefined || profile.accountMaxConcurrency)
          && ['companion-text', 'operator-decision'].includes(request.purpose);
        const reservedTokens = reservedInputTokens + prepared.maxOutputTokens;
        // A concurrent attempt can win between inspection and the locked quota check.
        // Only retry the rolled-back reservation check, never the HTTP call.
        for (;;) {
          dispatchStage = 'CAPACITY';
          if (canWait) await this.waitForOpenAiCompatibleReadCapacity(profile, accountPool, reservedTokens, providerDeadlineAt, signal);
          try {
            dispatchStage = 'DISPATCH_GUARD';
            await this.markDispatched(row, attempt, authority.generation, researchFence,
              request, prepared.maxOutputTokens, { profile, pool: accountPool, reservedTokens },
              prepared.inputEstimateTokens, profile, prepared.unifiedChildFence, signal);
            break;
          } catch (error) {
            if (!canWait || !(error instanceof DispatchCapacityRace)
              || !await this.waitMs(providerDeadlineAt - 2_000, signal, 500)) throw error;
          }
        }
        started = true;
      });
      responseReceived = true;
      const extracted = this.providerAdapter.extract(request, profile, prepared, generated.body);
      const costStatus = extracted.reportedCostStatus ?? (extracted.actualUsdMicros === undefined ? 'MISSING' : 'REPORTED');
      if (profile.canonicalRoute && (costStatus === 'MISSING' && profile.canonicalRoute.costPolicy !== 'EXTERNALLY_MANAGED'
        || exceedsTokenReservation(extracted.usage))) {
        await this.holdProviderUsageUnknown(row,attempt,authority.generation,budget,
          new OpenAiCompatibleProviderError('GENERATE','MALFORMED_RESPONSE',200,'SENT',extracted.usage,
            extracted.providerRequestId,extracted.actualUsdMicros,'VALIDATION',costStatus,'CANONICAL_ACCOUNTING_HOLD'),generated.responseHash);
        return this.finishWithoutDispatch(row,'UNKNOWN','UNKNOWN_OUTCOME',extracted.usage);
      }
      const cost = completionCost(profile, extracted.usage, budget.amount, extracted);
      const actual = cost.actual;
      const overEstimate = exceedsTokenReservation(extracted.usage);
      const costAnomaly = costStatus === 'MALFORMED' || cost.anomaly || qualifyingDeepSeek && overEstimate;
      costAnomalySeen = costAnomaly;
      if (costAnomaly) qualificationBudget?.markFreeProviderCostAnomaly();
      if (costStatus === 'MALFORMED') {
        await this.holdProviderUsageUnknown(row, attempt, authority.generation, budget,
          new OpenAiCompatibleProviderError('GENERATE', 'MALFORMED_RESPONSE', 200, 'SENT', extracted.usage,
            extracted.providerRequestId, undefined, undefined, 'MALFORMED', 'COST_MALFORMED'), generated.responseHash);
        return this.finishWithoutDispatch(row, 'FAILED', 'POLICY_DENIED');
      }
      await this.settleBudget(row, attempt, authority.generation, budget, actual,
        { ...extracted, reportedCostStatus: costStatus }, generated.responseHash, generated.rateLimit,
        (qualifyingDeepSeek || vibi && !vibiServing) && cost.overrun || (vibi || qualifyingDeepSeek) && overEstimate,
        true, undefined, costAnomaly);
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
      const providerError = error instanceof OpenAiCompatibleProviderError ? error : undefined;
      const knownUsage = providerError?.usage;
      if (started && profile.canonicalRoute && providerError?.malformedDetail === 'UNTRUSTED_TOKEN_ACCOUNTING') {
        await this.holdProviderUsageUnknown(row,attempt,authority.generation,budget,providerError,generated?.responseHash);
        return this.finishWithoutDispatch(row,'UNKNOWN','UNKNOWN_OUTCOME');
      }
      if (profile.canonicalRoute && !started) {
        // A lost database commit acknowledgement must never undo an already durable SENT fence.
        const attempts = await this.prisma.aiProviderAttempt.findMany({where:{requestRowId:row.id},select:{id:true,dispatchState:true}}).catch(() => []);
        const durable = attempts.find(a => a.id === attempt.id);
        if (durable?.dispatchState !== 'RESERVED') {
          if (durable?.dispatchState === 'DISPATCHING') {
            await this.holdProviderUsageUnknown(row,attempt,authority.generation,budget,
              new OpenAiCompatibleProviderError('GENERATE','TRANSPORT_FAILURE',undefined,'UNKNOWN'));
          }
          return this.finishWithoutDispatch(row,'UNKNOWN','UNKNOWN_OUTCOME');
        }
      }
      const failedBeforeDispatch = !started || (!profile.canonicalRoute && providerError?.dispatchCertainty === 'NOT_SENT');
      if (failedBeforeDispatch) {
        qualificationBudget?.release(request, 'GENERATE', meteredProvider);
        await this.releaseBudget(row, attempt, authority.generation, budget);
        const localCode = error instanceof BudgetLimitError ? 'BUDGET_LIMIT' : isRecord(error) && typeof error.code === 'string'
          && ['P1001','P1002','P1008','P1017','P2024','P2028','P2034'].includes(error.code) ? error.code : 'UNCLASSIFIED';
        await this.updateAttempt(row, attempt, authority.generation, 'NOT_SENT', { reservationId: null, reservedUsdMicros: 0n,
          observedInputTokens: 0, observedOutputTokens: 0, observedUsdMicros: 0n,
          outcome: providerError
            ? providerError.malformedDetail === 'TPM_REQUEST_TOO_LARGE'
              ? `${providerLabel}_${providerError.category}_NOT_SENT|CERTAINTY=NOT_SENT|USAGE=ZERO_NOT_DISPATCHED|ACCOUNTING=ZERO_NOT_DISPATCHED|TPM_REQUEST_TOO_LARGE`
              : `${providerLabel}_${providerError.category}_NOT_SENT|CERTAINTY=NOT_SENT|USAGE=ZERO_NOT_DISPATCHED|ACCOUNTING=ZERO_NOT_DISPATCHED`
            : `${providerLabel}_LOCAL_FAILURE|LOCAL_CODE=${localCode}|STAGE=${dispatchStage}|CERTAINTY=NOT_SENT|USAGE=ZERO_NOT_DISPATCHED|ACCOUNTING=ZERO_NOT_DISPATCHED`,
          settledAt: new Date(this.now()) }, false);
        const reason = error instanceof BudgetLimitError ? 'QUOTA_EXCEEDED' : errorReason(error);
        return this.finishWithoutDispatch(row, 'FAILED', reason === 'UNKNOWN_OUTCOME' ? 'UNAVAILABLE' : reason);
      }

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
        const costAnomaly = costStatus === 'MALFORMED' || cost.anomaly || qualifyingDeepSeek && overEstimate;
        if (costAnomaly) qualificationBudget?.markFreeProviderCostAnomaly();
        if (costStatus === 'MALFORMED' || profile.canonicalRoute && (costStatus === 'MISSING' && profile.canonicalRoute.costPolicy !== 'EXTERNALLY_MANAGED' || overEstimate)) {
          await this.holdProviderUsageUnknown(row, attempt, authority.generation, budget, providerError, generated.responseHash);
          return this.finishWithoutDispatch(row, 'FAILED', 'POLICY_DENIED', knownUsage);
        }
        const extracted = { result: {}, usage: knownUsage, responseHash: generated.responseHash,
          actualUsdMicros: actual, reportedCostStatus: costStatus, tokenDetails, providerRequestId: providerError.providerRequestId };
        const failureDiagnostic = providerError.category === 'MALFORMED_RESPONSE'
          && (providerError.malformedDetail === 'FINISH_LENGTH' || providerError.malformedDetail === 'INVALID_UNIFIED_RESULT')
          ? providerError.malformedDetail : undefined;
        await this.settleBudget(row, attempt, authority.generation, budget, actual, extracted, generated.responseHash, generated.rateLimit,
          (qualifyingDeepSeek || vibi && !vibiServing) && cost.overrun || (vibi || qualifyingDeepSeek) && overEstimate,
          true, undefined, costAnomaly, failureDiagnostic);
        qualificationBudget?.settle(request, 'GENERATE', { ...knownUsage, usdMicros: Number(actual) }, meteredProvider);
        return this.finishWithoutDispatch(row, 'FAILED', costAnomaly ? 'POLICY_DENIED' : errorReason(error), knownUsage);
      }

      // FIN-1 Class A & C: Definitive pre-generation reject (400 schema error, 401, 402, 403, 404, 422, 429)
      if (started && providerError && providerError.dispatchCertainty === 'SENT' && providerError.failureStage === 'PRE_GENERATION') {
        if (providerError.malformedDetail) {
          console.warn('[AiCapabilityService] Pre-generation provider reject', {
            requestId: row.requestId, detail: providerError.malformedDetail, status: providerError.providerStatus,
          });
        }
        const reportedActual = providerError.reportedCostStatus === 'REPORTED' ? providerError.actualUsdMicros : undefined;
        const costAnomaly = providerError.reportedCostStatus === 'MALFORMED'
          || (reportedActual !== undefined && (isFreeTierZeroCost && reportedActual > 0n || budget.amount > 0n && reportedActual > budget.amount));
        if (costAnomaly) qualificationBudget?.markFreeProviderCostAnomaly();
        if (providerError.reportedCostStatus !== 'MALFORMED' && (reportedActual !== undefined || isFreeTierZeroCost)) {
          const usage = providerError.usage ?? { inputTokens: reservedInputTokens, outputTokens: prepared.maxOutputTokens };
          const responseHash = generated?.responseHash ?? serviceBodyHash({ preGenerationReject: providerError.providerStatus ?? 0 });
          const actual = reportedActual ?? 0n;
          const retryLimit = providerError.providerStatus === 429
            ? `RETRY_UNTIL=${this.now() + (providerError.retryAfterMs ?? 60_000)}` : undefined;
          const accounting = reportedActual !== undefined ? 'REPORTED' : 'VERIFIED_FREE_TIER_ZERO_COST';
          const outcome = `GENERATE_${providerLabel}_${providerError.category}_HTTP_${providerError.providerStatus ?? 'NONE'}`
            + `|ORIGIN=${providerError.errorOrigin}|CERTAINTY=SENT|USAGE=${providerError.usage ? 'REPORTED' : 'UNKNOWN'}`
            + `|COST=${providerError.reportedCostStatus}|ACCOUNTING=${accounting}`
            + (providerError.malformedDetail ? `|DIAG=${providerError.malformedDetail}` : '')
            + (costAnomaly ? '|COST_ANOMALY=UNRECONCILED' : '')
            + (retryLimit ? `|${retryLimit}` : '');
          await this.settleBudget(row, attempt, authority.generation, budget, actual,
            { result: {}, usage, actualUsdMicros: reportedActual, reportedCostStatus: providerError.reportedCostStatus,
              providerRequestId: providerError.providerRequestId, responseHash },
            responseHash, retryLimit, false, providerError.usage !== undefined, outcome);
          qualificationBudget?.settle(request, 'GENERATE', { ...usage, usdMicros: Number(actual) }, meteredProvider);
        } else {
          await this.holdProviderUsageUnknown(row, attempt, authority.generation, budget, providerError,
            generated?.responseHash, 'UNREPORTED_CONSERVATIVE_HOLD');
        }
        return this.finishWithoutDispatch(row, 'FAILED', costAnomaly ? 'POLICY_DENIED' : errorReason(providerError));
      }

      // FIN-1 Class B: Definitive post-generation failure without usage (e.g. tool_use_failed, json_validate_failed, malformed 200 SENT)
      const isDefinitivePostGenerationReject = started && providerError !== undefined
        && providerError.dispatchCertainty === 'SENT'
        && providerError.failureStage === 'POST_GENERATION'
        && providerError.category !== 'TRANSIENT_SERVER_ERROR';
      if (isDefinitivePostGenerationReject) {
        if (providerError.malformedDetail) {
          console.warn('[AiCapabilityService] Post-generation provider failure', {
            requestId: row.requestId, detail: providerError.malformedDetail, status: providerError.providerStatus,
          });
        }
        const reportedActual = providerError.reportedCostStatus === 'REPORTED' ? providerError.actualUsdMicros : undefined;
        const costAnomaly = providerError.reportedCostStatus === 'MALFORMED'
          || (reportedActual !== undefined && (isFreeTierZeroCost && reportedActual > 0n || budget.amount > 0n && reportedActual > budget.amount));
        if (costAnomaly) qualificationBudget?.markFreeProviderCostAnomaly();
        if (providerError.reportedCostStatus !== 'MALFORMED' && (reportedActual !== undefined || isFreeTierZeroCost)) {
          const observedUsd = reportedActual ?? 0n;
          const usage = providerError.usage ?? { inputTokens: reservedInputTokens, outputTokens: prepared.maxOutputTokens };
          const accounting = reportedActual !== undefined ? 'REPORTED' : 'VERIFIED_FREE_TIER_ZERO_COST';
          const outcome = `GENERATE_${providerLabel}_${providerError.category}_HTTP_${providerError.providerStatus ?? 'NONE'}`
            + `|ORIGIN=${providerError.errorOrigin}|CERTAINTY=SENT|USAGE=${providerError.usage ? 'REPORTED' : 'UNKNOWN'}`
            + `|COST=${providerError.reportedCostStatus}|ACCOUNTING=${accounting}`
            + (providerError.malformedDetail ? `|DIAG=${providerError.malformedDetail}` : '')
            + (costAnomaly ? '|COST_ANOMALY=UNRECONCILED' : '');
          await this.settleBudget(row, attempt, authority.generation, budget, observedUsd,
            { result: {}, usage, actualUsdMicros: reportedActual, reportedCostStatus: providerError.reportedCostStatus,
              tokenDetails: providerError.tokenDetails, providerRequestId: providerError.providerRequestId,
              responseHash: generated?.responseHash ?? serviceBodyHash({ postGenerationReject: providerError.providerStatus ?? 0 }) },
            generated?.responseHash ?? serviceBodyHash({ postGenerationReject: providerError.providerStatus ?? 0 }),
            generated?.rateLimit, false, providerError.usage !== undefined, outcome);
          qualificationBudget?.settle(request, 'GENERATE', { ...usage, usdMicros: Number(observedUsd) }, meteredProvider);
        } else {
          // Paid tier post-gen reject without usage: execution FAILED, dispatch SENT, keep conservative USD hold.
          await this.holdProviderUsageUnknown(row, attempt, authority.generation, budget, providerError, generated?.responseHash, 'UNREPORTED_CONSERVATIVE_HOLD');
        }
        return this.finishWithoutDispatch(row, 'FAILED', costAnomaly ? 'POLICY_DENIED' : errorReason(providerError));
      }

      // FIN-1 Class D: True transport/upstream ambiguous outcome -> isolated UNKNOWN (or conservative hold)
      const sentWithoutAuthoritativeUsage = started && providerError !== undefined
        && providerError.category !== 'RESPONSE_TOO_LARGE'
        && (providerError.providerStatus !== undefined || responseReceived && providerError.category === 'MALFORMED_RESPONSE');
      if (sentWithoutAuthoritativeUsage) {
        if (providerError.malformedDetail) {
          console.warn('[AiCapabilityService] Malformed or transient completion response', {
            requestId: row.requestId, detail: providerError.malformedDetail,
          });
        }
        const actual = providerError.actualUsdMicros ?? 0n;
        const costAnomaly = providerError.reportedCostStatus === 'MALFORMED' || budget.amount > 0n && actual > budget.amount;
        if (costAnomaly) qualificationBudget?.markFreeProviderCostAnomaly();
        await this.holdProviderUsageUnknown(row, attempt, authority.generation, budget, providerError, generated?.responseHash,
          isFreeTierZeroCost ? 'UNREPORTED_NONZERO_POSSIBLE' : 'UNREPORTED_CONSERVATIVE_HOLD');
        return this.finishWithoutDispatch(row, 'UNKNOWN', costAnomaly ? 'POLICY_DENIED' : errorReason(error));
      }

      const certainty = providerError ? providerError.dispatchCertainty : 'UNKNOWN';
      await this.updateAttempt(row, attempt, authority.generation, 'UNKNOWN', {
        outcome: `GENERATE_${providerLabel}_${providerError ? providerError.category : 'UNKNOWN'}_HTTP_${providerError ? providerError.providerStatus ?? 'NONE' : 'NONE'}`
          + `|ORIGIN=${providerError ? providerError.errorOrigin : 'UNKNOWN'}|CERTAINTY=${certainty}`
          + `|USAGE=${isFreeTierZeroCost ? 'UNREPORTED_NONZERO_POSSIBLE' : 'UNKNOWN'}`
          + `|ACCOUNTING=${isFreeTierZeroCost && budget.amount === 0n ? 'UNREPORTED_NONZERO_POSSIBLE' : 'UNREPORTED_CONSERVATIVE_HOLD'}`
          + (costAnomalySeen ? '|COST_ANOMALY=UNRECONCILED' : ''),
        ...(providerError?.providerRequestId ? { providerRequestId: providerError.providerRequestId } : {}),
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

  private async waitMs(deadlineAt: number, signal?: AbortSignal,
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

  private async isLinkedFailoverEligible(rowId: string, lastResult: AiRequestView,
    _sourceProvider: string | null, _targetProvider: string, canonical = false): Promise<boolean> {
    if (lastResult.status !== 'FAILED') return false;
    const attempts = await this.prisma.aiProviderAttempt.findMany({
      where: { requestRowId: rowId },
      orderBy: { attemptNumber: 'desc' },
      select: { attemptNumber: true, phase: true, dispatchState: true, outcome: true },
    });
    const ordered = [...attempts].sort((a, b) => b.attemptNumber - a.attemptNumber);
    const latest = ordered[0];
    if (!latest || typeof latest.outcome !== 'string') return false;
    if (canonical) return ordered.length === 1 && latest.phase === 'GENERATE' && latest.dispatchState === 'NOT_SENT'
      && /\|CERTAINTY=NOT_SENT\|USAGE=ZERO_NOT_DISPATCHED\|ACCOUNTING=ZERO_NOT_DISPATCHED(?:\||$)/u.test(latest.outcome);
    if (latest.dispatchState === 'NOT_SENT') {
      return /^GENERATE_(?:GROQ|DEEPSEEK|VIBI|OPENAI_COMPATIBLE)_[A-Z_]+_HTTP_(?:NONE|\d{3}).*\|CERTAINTY=NOT_SENT(?:\||$)/u.test(latest.outcome);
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
    childFence?: UnifiedChildExecutionFence,
  ): Promise<AiRequestView> {
    let currentResult = initialResult;
    let parent = row;
    for (const candidate of failoverCandidates.slice(0, request.resource?.kind === 'UNIFIED_RUN' ? 1 : 2)) {
      if (signal?.aborted || this.now() + 3_000 >= deadlineAt) break;
      if (!await this.isLinkedFailoverEligible(parent.id, currentResult, parent.provider ?? null, candidate.provider, Boolean(candidate.canonicalRoute))) continue;
      const capacity = await this.capacityAvailability(candidate, authority);
      if (capacity === 'COMMON_UNAVAILABLE' || capacity === 'GLOBAL_SPEND_SAFETY') break;
      if (capacity !== 'AVAILABLE') continue;
      const requestId = capabilityRequestId(`nexedu.provider-fallback.v1\0${row.requestId}\0${candidate.provider}\0${candidate.projectId}\0${candidate.model}`
        + (candidate.canonicalRoute ? '\0' + candidate.canonicalRoute.bindingVersion : ''));
      const alternate = { ...request, requestId };
      let nextPrepared: PreparedProviderRequest;
      try {
        nextPrepared = this.providerAdapter.prepare(alternate, candidate);
        if (childFence) nextPrepared.unifiedChildFence = childFence;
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

  private async assertActorAccess(request: AiCapabilityRequest, _profile?: ProviderProfile): Promise<void> {
    if (!this.agentAccounts || !['companion-text', 'operator-decision', 'career-intelligence', 'research-text'].includes(request.purpose)) return;
    const owner = await this.persistedCapabilityOwner(request).catch(() => undefined);
    const actorId = owner?.ownerId ?? request.provenance.actorId
      ?? (request.purpose === 'career-intelligence' && request.resource?.kind === 'CAREER_PROFILE' ? request.resource.id : undefined);
    if (!actorId) throw new AiCapabilityError('FORBIDDEN');
    try { await this.agentAccounts.assertActive({ userId: actorId, userRole: '', traceId: request.provenance.traceId ?? request.requestId }); }
    catch { throw new AiCapabilityError('FORBIDDEN'); }
  }

  private async governedCandidates(capability: AiCapability, authorityActive: boolean,
    operation?: AiCapabilityRequest['operation'],
    governanceSnapshot?: Awaited<ReturnType<AiGovernanceService['read']>>): Promise<ProviderProfile[]> {
    const candidates = this.registry.getCapabilityCandidates(capability, authorityActive, operation);
    const ordered = candidates;
    let governanceRevision = 0;
    if (this.governance) {
      const { config, revision } = governanceSnapshot ?? await this.governance.read();
      governanceRevision = revision;
      const feature = this.governanceFeature(capability, operation);
      if (feature && !config.features[feature].enabled) return [];
    }
    const manifest = this.qualificationRuntime?.manifest;
    if (manifest?.qualificationProvider === 'DEEPSEEK') {
      const pin = manifest.pinnedRoute;
      const pricing = manifest.deepseekOperatorPricing;
      if (capability !== 'operator-decision' || !pin || !pricing || !candidates[0]) return [];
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
    const textRoutes = configured.filter(candidate => candidate.provider === 'groq' || candidate.provider === 'deepseek' || candidate.provider === 'openai-compatible');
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
    _authoritySnapshot?: Authority | null,
  ): Promise<{ state: CapacityState; retryAtMs?: number; waitDimension?: string }> {
    if (!profile.enabled || !profile.projectId || !profile.model) return { state: 'PROJECT_UNAVAILABLE' };
    try {
      if (isOpenAiCompatibleFamilyProvider(profile.provider)) {
        if (!this.isCacheAvailable()) return { state: 'COMMON_UNAVAILABLE' };
        const capacity = await this.inspectOpenAiCompatibleCapacity(this.prisma, profile, this.providerAccountPool(profile), 1);
        if (capacity.ok) return { state: 'AVAILABLE' };
        if (capacity.kind === 'WAIT_CAPACITY') return { state: capacity.dimension === 'COOLDOWN' ? 'PROJECT_PROVIDER_HOLD' : 'PROJECT_QUOTA_EXCEEDED',
          retryAtMs: capacity.retryAtMs, waitDimension: capacity.dimension };
        return { state: capacity.kind === 'UNAVAILABLE' && capacity.reason === 'COST_ANOMALY' ? 'GLOBAL_SPEND_SAFETY' : 'PROJECT_UNAVAILABLE' };
      }
      return { state: 'PROJECT_UNAVAILABLE' };
    } catch { return { state: 'COMMON_UNAVAILABLE' }; }
  }

  private async markDispatched(row: any, attempt: any, generation: number,
    researchFence?: { taskId: string; workflowEpoch: number; leaseToken: number; inferenceWorkflowEpoch?: number },
    capabilityRequest?: AiCapabilityRequest,
    preparedMaxOutputTokens?: number,
    groq?: { profile: ProviderProfile; pool: string; reservedTokens: number },
    preparedInputTokens?: number,
    providerProfile?: ProviderProfile, childFence?: UnifiedChildExecutionFence, signal?: AbortSignal): Promise<void> {
    let verifiedPacketHash: string | undefined;
    if (providerProfile?.canonicalRoute) {
      const intent = aiInferenceIntentV1Schema.parse(capabilityRequest?.input);
      const packet = await this.assertUnifiedBinding(this.prisma,intent,generation,false,childFence);
      if (!packet) throw new AiCapabilityError('FORBIDDEN');
      const hasCatalogContext = packet.passages.some(passage => passage.sourceRef.sourceOwner === 'CATALOG')
        || Boolean(packet.selectedSources?.length);
      if (hasCatalogContext) {
        const profileId = providerProfile.canonicalRoute.profileId;
        if (!isApprovedKnowledgeExportProfile(profileId, intent.purpose)) throw new AiCapabilityError('FORBIDDEN');
      }
      if (packet.passages.length || packet.selectedSources?.length) {
        const profileId = providerProfile.canonicalRoute.profileId;
        if (!this.unifiedSourceRevalidation) throw new AiCapabilityError('FORBIDDEN');
        const timeout = AbortSignal.timeout(Math.max(1,Date.parse(intent.deadlineAt) - this.now()));
        const fenceSignal = signal ? AbortSignal.any([signal,timeout]) : timeout;
        const expected = serviceBodyHash(packet);
        const checked = await this.unifiedSourceRevalidation(packet,fenceSignal,profileId);
        if (fenceSignal.aborted || serviceBodyHash(checked) !== expected) throw new AiCapabilityError('FORBIDDEN');
      }
      verifiedPacketHash = packet.packetHash;
    }
    let delegatedBinding: { delegationId: string; packetHash: string; storedPacketHash: string; inputHash: string;
      acceptedBriefHash: string } | undefined;
    let standaloneBinding: { packetHash: string; inputHash: string; acceptedBriefHash: string } | undefined;
    if (researchFence) {
      const task = await this.prisma.researchTask.findUnique({ where: { id: researchFence.taskId },
        select: { ownerId: true, input: true, profileVersion: true, termsVersion: true, sourcePolicyVersion: true, delegationId: true, workingExpiresAt: true,
          delegation: { select: { ownerId: true, state: true, contextPacket: true, packetHash: true, consent: true, payloadExpiresAt: true } } } });
      if (task?.delegationId) {
        const packet = researchContextPacketV1Schema.safeParse(task.delegation?.contextPacket);
        const consent = task.delegation?.consent;
        if (!packet.success || !isRecord(consent) || consent.packetHash !== packet.data.packetHash
          || consent.actorId !== task.ownerId || task.delegation?.ownerId !== task.ownerId || task.delegation?.state !== 'ACCEPTED'
          || task.delegation?.packetHash !== packet.data.packetHash
          || task.delegation.payloadExpiresAt.getTime() <= this.now()
          || task.profileVersion !== packet.data.exportBinding.profileVersion
          || task.termsVersion !== packet.data.exportBinding.termsVersion
          || task.sourcePolicyVersion !== packet.data.exportBinding.sourcePolicyVersion
          || ![PUBLISHER_INDEX_POLICY_VERSION, PUBLISHER_INDEX_POLICY_VERSION_V2].includes(task.sourcePolicyVersion)) throw new AiCapabilityError('CONSENT_STALE');
        if (!isRecord(task.input) || task.input.goal !== packet.data.goal || task.input.language !== packet.data.language
          || task.input.additionalContext !== researchContextAdditionalText(packet.data)
          || task.sourcePolicyVersion === PUBLISHER_INDEX_POLICY_VERSION_V2
            && serviceBodyHash(task.input.seeds ?? []) !== serviceBodyHash(packet.data.seedUrls ?? [])) throw new AiCapabilityError('CONSENT_STALE');
        try { await validateResearchContext(packet.data, this.contextOwner, task.ownerId, row.requestId); }
        catch { throw new AiCapabilityError('CONSENT_STALE'); }
        if (task.delegation.payloadExpiresAt.getTime() <= this.now()) throw new AiCapabilityError('CONSENT_STALE');
        delegatedBinding = { delegationId: task.delegationId, packetHash: packet.data.packetHash,
          storedPacketHash: serviceBodyHash(task.delegation.contextPacket), inputHash: serviceBodyHash(task.input),
          acceptedBriefHash: serviceBodyHash({ version: 1, packetHash: packet.data.packetHash, goal: packet.data.goal,
            language: packet.data.language, focusQuestions: packet.data.focusQuestions, constraints: packet.data.constraints }) };
      } else if (task && !task.delegationId && task.sourcePolicyVersion === PUBLISHER_INDEX_POLICY_VERSION_V2) {
        if (!(task.workingExpiresAt instanceof Date) || task.workingExpiresAt.getTime() <= this.now()) {
          throw new AiCapabilityError('CONSENT_STALE');
        }
        const parsedInput = startResearchInputV1Schema.safeParse(task.input);
        if (!parsedInput.success || parsedInput.data.consent.accepted !== true
          || parsedInput.data.consent.profileVersion !== task.profileVersion
          || parsedInput.data.consent.termsVersion !== task.termsVersion) {
          throw new AiCapabilityError('CONSENT_STALE');
        }
        const ssrcDemoBinding = resolveDevelopmentSsrcDemoBinding(parsedInput.data);
        const expectedBrief = buildStandaloneResearchLiteBrief(parsedInput.data, ssrcDemoBinding);
        standaloneBinding = {
          packetHash: expectedBrief.packetHash,
          inputHash: serviceBodyHash(task.input),
          acceptedBriefHash: serviceBodyHash(expectedBrief),
        };
      }
    }
    const changed = await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM ai_runtime_authorities WHERE id = 'ai' FOR UPDATE`;
      if (typeof tx.$executeRaw === 'function') await tx.$executeRaw`SELECT pg_advisory_xact_lock(708281119)`;
      const authority = await tx.aiRuntimeAuthority.findUnique({
        where: { id: 'ai' },
        select: { generation: true, state: true, capacityRevision: true },
      });
      if (!authority || authority.generation !== generation || authority.state !== 'ACTIVE') return false;
      const request = await tx.aiProviderRequest.findUnique({
        where: { id: row.id },
        select: { id: true, dispatchGeneration: true, capability: true, callerService: true, requestId: true, inputHash: true,
          ownerResourceRef: true, provider: true, deadlineAt: true, projectId: true, model: true, profileVersion: true, routingSnapshot: true },
      });
      if (!request || request.dispatchGeneration !== generation || !isOpenAiCompatibleFamilyProvider(request.provider)) return false;
      const binding = isRecord(request.routingSnapshot) ? request.routingSnapshot : undefined;
      if (providerProfile?.canonicalRoute) {
        const route = providerProfile.canonicalRoute;
        const intent = aiInferenceIntentV1Schema.safeParse(capabilityRequest?.input);
        if (!intent.success || binding?.logicalStepId !== intent.data.logicalStepId || binding.runId !== intent.data.runId
          || !isRecord(binding.resolvedRoute) || binding.resolvedRoute.bindingVersion !== route.bindingVersion
          || request.inputHash !== serviceBodyHash(intent.data)
          || !this.registry.getUnifiedCandidates(intent.data.taskClass,true).some(p => p.routeVersion === route.bindingVersion)) return false;
        await tx.$queryRaw`SELECT id FROM ai_unified_runs WHERE id = ${intent.data.runId} FOR UPDATE`;
        await tx.$queryRaw`SELECT id FROM learning_companion_conversations WHERE id = ${intent.data.conversationId} FOR UPDATE`;
        await tx.$queryRaw`SELECT s.id FROM ai_study_sessions s JOIN ai_unified_runs r ON s.id = r.session_id WHERE r.id = ${intent.data.runId} FOR UPDATE OF s`;
        await tx.$queryRaw`SELECT c.id FROM ai_child_tasks c JOIN ai_run_step_reservations s ON s.id = c.allocation_id
          WHERE s.run_id = ${intent.data.runId} AND s.logical_step_id = ${intent.data.logicalStepId} FOR UPDATE OF c`;
        const packet = await this.assertUnifiedBinding(tx,intent.data,generation,false,childFence);
        if (!packet || packet.packetHash !== verifiedPacketHash || signal?.aborted) return false;
      }
      if ((request.provider === 'deepseek' || request.provider === 'openai-compatible') && binding?.gatewayId !== undefined) {
        const profile = groq?.profile;
        if (!profile || profile.provider !== request.provider || binding.logicalModelId !== profile.logicalModelId
          || binding.gatewayId !== profile.gatewayId || binding.routeVersion !== profile.routeVersion
          || binding.accountAlias !== profile.accountAlias || binding.model !== profile.model
          || binding.profileVersion !== profile.profileVersion || binding.termsVersion !== profile.termsVersion) return false;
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
      if (vibiServing && (request.callerService !== 'ai-service'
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
            workerSlot: true,
            leaseUntil: true,
            deadlineAt: true,
            ownerId: true,
            sourcePolicyVersion: true,
            usageJournal: true,
            delegationId: true,
            workingExpiresAt: true,
          },
        });
        let delegatedExpiry = Infinity;
        if (delegatedBinding) {
          const delegation = await tx.researchDelegation.findUnique({ where: { id: delegatedBinding.delegationId },
            select: { packetHash: true, contextPacket: true, consent: true, payloadExpiresAt: true } });
          if (!task || task.delegationId !== delegatedBinding.delegationId || serviceBodyHash(task.input) !== delegatedBinding.inputHash
            || delegation?.packetHash !== delegatedBinding.packetHash || !isRecord(delegation.consent)
            || delegation.consent.packetHash !== delegatedBinding.packetHash || !isRecord(delegation.contextPacket)
            || delegation.contextPacket.packetHash !== delegatedBinding.packetHash
            || serviceBodyHash(delegation.contextPacket) !== delegatedBinding.storedPacketHash) return false;
          delegatedExpiry = Math.min(delegation.payloadExpiresAt.getTime(), task.workingExpiresAt.getTime());
        } else if (standaloneBinding) {
          if (!task || task.delegationId || serviceBodyHash(task.input) !== standaloneBinding.inputHash) return false;
          delegatedExpiry = task.workingExpiresAt.getTime();
        }
        let nowMs = this.now();
        if (this.now === Date.now && typeof tx.$queryRaw === 'function') {
          const clockRows = await tx.$queryRaw<Array<{ db_now?: Date }>>`SELECT NOW() AS db_now`.catch(() => []);
          const dbNow = clockRows?.[0]?.db_now;
          if (dbNow instanceof Date && Number.isFinite(dbNow.getTime())) {
            nowMs = dbNow.getTime();
          }
        }
        const sessionCheck = task
          ? evaluateResearchExecutionSessionAndWindow({
              acceptedAt: task.acceptedAt,
              nowMs,
              usageJournal: task.usageJournal,
              currentExecutionSessionId: resolveCurrentResearchExecutionSessionId(generation),
            })
          : { allowed: false as const, reason: 'RESEARCH_EXECUTION_SESSION_STALE' as const };
        if (delegatedExpiry <= nowMs) return false;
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
          delegatedExpiry,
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
          const extendedFence = researchFence as ResearchDispatchFence;
          if (extendedFence.lane !== undefined && extendedFence.lane !== 'RESEARCH') {
            return false;
          }
          if (
            extendedFence.capacityRevision !== undefined &&
            authority.capacityRevision !== undefined &&
            authority.capacityRevision !== extendedFence.capacityRevision
          ) {
            return false;
          }
          if (extendedFence.slot !== undefined && task.workerSlot !== extendedFence.slot) {
            return false;
          }
          if (extendedFence.permitValidUntil !== undefined) {
            if (!Number.isFinite(extendedFence.permitValidUntil) || extendedFence.permitValidUntil <= nowMs) {
              return false;
            }
            dispatchUntil = Math.min(dispatchUntil, extendedFence.permitValidUntil);
          }
          const journal = isRecord(task.usageJournal) ? task.usageJournal : undefined;
          if (request.capability === 'research-text') {
            if (!capabilityRequest || capabilityRequest.purpose !== 'research-text'
              || capabilityRequest.resource?.kind !== 'RESEARCH_TASK'
              || capabilityRequest.resource.id !== fencedTaskId) return false;
            const usesLangGraphOnlySchema = ['research.plan.v2', 'research.next-action.v1']
              .includes(capabilityRequest.inputSchema);
            if (journal?.version === 2 && journal?.engine === 'LANGGRAPH_V2') {
              await this.assertResearchV2DispatchBudget(tx, task, request, attempt, researchFence, capabilityRequest,
                preparedMaxOutputTokens, vibiAuthorization, preparedInputTokens, providerProfile,
                delegatedBinding ?? standaloneBinding);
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
          'default', tx);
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
          const modelAllowed = request.model === pin.model || Boolean(preferred && request.model === preferred);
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
          'default', tx);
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
      if (groq) await this.assertOpenAiCompatibleQuota(tx, groq.profile, groq.pool, groq.reservedTokens);
      if (dispatchUntil !== Number.MAX_SAFE_INTEGER && dispatchUntil <= this.now()) return false;
      const result = await tx.aiProviderAttempt.updateMany({ where: { id: attempt.id, dispatchState: 'RESERVED' }, data: { dispatchState: 'DISPATCHING' } });
      if (!result.count) return false;
      if (providerProfile?.canonicalRoute && capabilityRequest) {
        const claim = await tx.aiRunStepReservation.updateMany({where:{runId:capabilityRequest.resource!.id,
          logicalStepId:String(capabilityRequest.input.logicalStepId),providerRequestId:String(capabilityRequest.input.requestId),
          requestHash:request.inputHash,status:'RESERVED',providerAttemptId:null},
          data:{providerAttemptId:attempt.attemptId,status:'SENT'}});
        if (claim.count !== 1) throw new AiCapabilityError('FORBIDDEN');
      }
      await tx.aiProviderRequest.updateMany({ where: { id: row.id, dispatchGeneration: generation }, data: { status: 'RUNNING' } });
      return true;
    }, { timeout: 15_000 });
    if (!changed) throw new AiCapabilityError('UNAVAILABLE');
  }

  private async inspectOpenAiCompatibleCapacity(
    tx: Prisma.TransactionClient,
    profile: ProviderProfile,
    pool: string,
    reservedTokens: number,
  ): Promise<ProviderCapacityInspectionResult> {
    const limits = profile.limits;
    const enabledWithoutMinuteLimits = ['deepseek', 'vibi', 'openai-compatible'].includes(profile.provider)
      && profile.eligibilityState === 'ENABLED';
    if (!limits && !enabledWithoutMinuteLimits && profile.tokensPerDay === undefined) {
      return { ok: false, kind: 'UNAVAILABLE', reason: 'NOT_CONFIGURED' };
    }
    const now = this.now();
    const accountScope = profile.accountAlias
      ? { OR: [{ quotaPool: pool }, { request: { projectId: profile.accountAlias } }] }
      : { quotaPool: pool };
    const poolScope = { ...accountScope, phase: 'GENERATE' as const };
    if (profile.canonicalRoute) {
      const unknownHoldWindowStart = profile.canonicalRoute.costPolicy === 'EXTERNALLY_MANAGED' ? now : now - 86_400_000;
      const uncertain = await tx.aiProviderAttempt.findFirst({
        where: { ...poolScope, dispatchState: 'UNKNOWN', deadlineAt: { gt: new Date(unknownHoldWindowStart) } },
        select: { id: true },
      });
      if (uncertain) return {ok:false,kind:'UNAVAILABLE',reason:'COST_ANOMALY'};
      const executing = await tx.aiProviderAttempt.count({where:{...poolScope,dispatchState:'DISPATCHING'}});
      if (executing >= profile.accountMaxConcurrency!) return {ok:false,kind:'WAIT_CAPACITY',dimension:'COOLDOWN',retryAtMs:this.now() + 1_000};
    }
    const chargeable = { dispatchState: { in: ['DISPATCHING', 'SETTLED', 'UNKNOWN'] as ('DISPATCHING' | 'SETTLED' | 'UNKNOWN')[] } };
    const anomaly = await tx.aiProviderAttempt.findFirst({ where: { AND: [poolScope, { OR: [...(profile.provider === 'vibi' ? [{ outcome: 'VIBI_ACCOUNTING_LIMIT_EXCEEDED' }] : []),
        { outcome: 'GROQ_COST_MALFORMED_UNRECONCILED' },
        { outcome: { contains: '|COST=MALFORMED' } }, { outcome: { endsWith: '|COST_ANOMALY=UNRECONCILED' } }] }] }, select: { id: true } });
    if (anomaly) return { ok: false, kind: 'UNAVAILABLE', reason: 'COST_ANOMALY' };
    if (!limits && profile.tokensPerDay === undefined) return { ok: true, remainingMinuteTokens: Infinity,
      remainingDayTokens: Infinity, remainingMinuteRequests: Infinity, remainingDayRequests: Infinity };
    if (limits && reservedTokens > limits.tpm) {
      return { ok: false, kind: 'REQUEST_TOO_LARGE', maxWindowTokens: limits.tpm };
    }
    const attempts = await tx.aiProviderAttempt.findMany({ where: { ...poolScope, ...chargeable,
      deadlineAt: { gt: new Date(now - 86_400_000) } },
    select: { dispatchState: true, createdAt: true, settledAt: true, deadlineAt: true, observedInputTokens: true, observedOutputTokens: true,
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
    const day = attempts.filter(item => attemptTimeMs(item) > now - 86_400_000);
    const dailyRequests = limits?.rpd;
    if (dailyRequests !== undefined && day.length >= dailyRequests) {
      const oldestDayMs = Math.min(...day.map(attemptTimeMs));
      return { ok: false, kind: 'WAIT_CAPACITY', dimension: 'RPD', retryAtMs: oldestDayMs + 86_401_000 };
    }
    const dailyTokens = day.reduce((sum, item) => sum + tokenCount(item), 0);
    if (profile.tokensPerDay !== undefined && dailyTokens + reservedTokens > profile.tokensPerDay) {
      const oldestDayMs = day.length > 0 ? Math.min(...day.map(attemptTimeMs)) : now;
      return { ok: false, kind: 'WAIT_CAPACITY', dimension: 'TPD', retryAtMs: oldestDayMs + 86_401_000 };
    }
    const minuteTokens = minute.reduce((sum, item) => sum + tokenCount(item), 0);
    if (limits && (minute.length >= limits.rpm || minuteTokens + reservedTokens > limits.tpm)) {
      const oldestMinuteMs = minute.length > 0 ? Math.min(...minute.map(attemptTimeMs)) : now;
      return {
        ok: false,
        kind: 'WAIT_CAPACITY',
        dimension: minute.length >= limits.rpm ? 'RPM' : 'TPM',
        // Live reservations can settle well before their deadline. Recheck without releasing any quota.
        retryAtMs: Math.min(Math.max(now + 1_000, oldestMinuteMs + 61_000),
          minute.some(item => item.dispatchState === 'DISPATCHING') ? now + 5_000 : Infinity),
      };
    }
    return {
      ok: true,
      remainingMinuteTokens: limits ? Math.max(0, limits.tpm - minuteTokens) : Infinity,
      remainingDayTokens: profile.tokensPerDay === undefined ? Infinity : Math.max(0, profile.tokensPerDay - dailyTokens),
      remainingMinuteRequests: limits ? Math.max(0, limits.rpm - minute.length) : Infinity,
      remainingDayRequests: dailyRequests === undefined ? Infinity : Math.max(0, dailyRequests - day.length),
    };
  }

  private async assertOpenAiCompatibleQuota(tx: Prisma.TransactionClient, profile: ProviderProfile, pool: string, reservedTokens: number): Promise<void> {
    const cap = await this.inspectOpenAiCompatibleCapacity(tx, profile, pool, reservedTokens);
    if (cap.ok) return;
    if (cap.kind === 'UNAVAILABLE') {
      throw new AiCapabilityError(cap.reason === 'COST_ANOMALY' ? 'FORBIDDEN' : 'UNAVAILABLE');
    }
    if (cap.kind === 'WAIT_CAPACITY' && ['RPM', 'TPM', 'COOLDOWN'].includes(cap.dimension)) throw new DispatchCapacityRace();
    throw new BudgetLimitError();
  }

  private async waitForOpenAiCompatibleReadCapacity(profile: ProviderProfile, pool: string, reservedTokens: number,
    deadlineAt: number, signal?: AbortSignal): Promise<void> {
    while (true) {
      signal?.throwIfAborted();
      const capacity = await this.inspectOpenAiCompatibleCapacity(this.prisma, profile, pool, reservedTokens);
      if (capacity.ok || capacity.kind !== 'WAIT_CAPACITY' || !['TPM', 'RPM', 'COOLDOWN'].includes(capacity.dimension)) return;
      if (capacity.retryAtMs + 2_000 >= deadlineAt
        || !await this.waitMs(deadlineAt, signal, Math.max(1, capacity.retryAtMs - this.now()))) {
        throw new BudgetLimitError();
      }
    }
  }

  async submitResearchV2Step(
    callerService: string,
    rawRequest: unknown,
    scopes: readonly string[],
    signal: AbortSignal | undefined,
    researchFence: ResearchDispatchFence,
    options?: { providerPin?: 'groq' | 'deepseek' | 'vibi' | 'openai-compatible'; interactiveReserveTokens?: number },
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
        if (!isOpenAiCompatibleFamilyProvider(latest.provider) && latest.provider !== 'gemini') {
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
      if (profile.provider === 'vibi') {
        if (hasVibiGrantEnv && !vibiAuth) return false;
        if (!vibiEvidenceExportable(request.input)) return false;
        return request.consent.accepted === true
          && request.consent.profileVersion === profile.profileVersion
          && request.consent.termsVersion === profile.termsVersion;
      }
      if (profile.provider === 'groq' || profile.provider === 'deepseek' || profile.provider === 'openai-compatible') {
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
        const prepared = this.providerAdapter.prepare(request, profile);
        const maxWindowTokens = route.provider === 'groq' ? (profile.limits?.tpm ?? 8_000)
          : (profile.limits?.tpm ?? (profile.maxInputTokens + profile.maxOutputTokens));
        maxEmptyWindowTokens = Math.max(maxEmptyWindowTokens, maxWindowTokens);
        const inputEstimate = prepared.inputEstimateTokens ?? 0;
        const estimatedWindowTokens = inputEstimate + prepared.maxOutputTokens;
        const fitsEmptyWindow = route.provider === 'deepseek' || route.provider === 'vibi' || route.provider === 'openai-compatible'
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

      if (profile.limits) {
        const maxTpm = profile.limits.tpm;
        const interactiveHeadroom = Math.min(options?.interactiveReserveTokens ?? 0, Math.max(0, maxTpm - estimatedWindowTokens));
        const cap = await this.inspectOpenAiCompatibleCapacity(
          this.prisma,
          profile,
          this.providerAccountPool(profile),
          estimatedWindowTokens + interactiveHeadroom,
        );
        if (!cap.ok) {
          if (cap.kind === 'WAIT_CAPACITY') {
            waitCandidates.push({ retryAtMs: cap.retryAtMs, dimension: `${route.provider.toUpperCase()}_${cap.dimension}` });
          } else if (cap.kind === 'REQUEST_TOO_LARGE') {
            // Only interactive headroom pushed it over; still wait if empty window fits.
            if (estimatedWindowTokens <= maxTpm) {
              waitCandidates.push({ retryAtMs: this.now() + 30_000, dimension: `${route.provider.toUpperCase()}_INTERACTIVE_HEADROOM` });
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
      if (view.status === 'UNKNOWN' || proj?.dispatchCertainty === 'UNKNOWN') {
        return { kind: 'BLOCKED_UNKNOWN', requestId: attemptRequestId, reason: 'PROVIDER_OUTCOME_UNCERTAIN' };
      }
      if (view.status === 'FAILED' && view.reason === 'PROVIDER_RESPONSE_INVALID' && proj?.dispatchCertainty === 'SENT') {
        return { kind: 'FAILED', reason: view.reason };
      }
      const definitive429 = proj?.providerFailure?.providerStatus === 429;
      const isProviderTransient = proj?.providerFailure?.category === 'TRANSIENT_SERVER_ERROR'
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
    const extractedPayload=extracted&&isRecord(extracted.result)&&!('mode' in extracted.result)?extracted.result:undefined;
    const parsedDraft = extractedPayload && researchResultV1Schema.safeParse(extractedPayload.result);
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
    delegatedBinding?: { packetHash: string; acceptedBriefHash: string },
  ): boolean {
    try {
      const input = isRecord(request.input) ? request.input : undefined;
      if (journal.quality?.finalizationVersion === 3) {
        return this.isResearchLiteDispatchPayloadBound(request, journal, allowedPublisherKeys, delegatedBinding);
      }
      const brief = journal.quality?.brief;
      if (!input || !brief || input.qualityVersion !== 1 || !Array.isArray(input.artifacts) || input.artifacts.length !== 0
        || input.contentVersion !== journal.quality?.contentVersion
        || input.finalizationVersion !== journal.quality?.finalizationVersion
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
        maxInputTokens: journal.quality?.finalizationVersion === 2 ? 8_000 : 32_000,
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
      if (journal.quality?.finalizationVersion === 2 && serviceBodyHash(input.sourceTargets ?? {})
        !== serviceBodyHash(Object.fromEntries(selected.data.map(item =>
          [item.evidenceId, journal.quality?.sourceTargets?.[item.evidenceId]])))) return false;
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

  private isResearchLitePlanDispatchPayloadBound(
    request: AiCapabilityRequest,
    journal: z.infer<typeof researchExecutionJournalV2Schema>,
    allowedPublisherKeys: readonly string[] | undefined,
    delegatedBinding: { packetHash: string; acceptedBriefHash: string } | undefined,
  ): boolean {
    const input = isRecord(request.input) ? request.input : undefined;
    const quality = journal.quality;
    const acceptedBrief = researchLiteAcceptedBriefV1Schema.safeParse(quality?.researchLiteBrief);
    if (!input || !quality || !acceptedBrief.success || !allowedPublisherKeys?.length || !delegatedBinding
      || acceptedBrief.data.criterionEvidenceV2 || quality.criterionEvidenceV2 || journal.plan
      || delegatedBinding.packetHash !== acceptedBrief.data.packetHash
      || delegatedBinding.acceptedBriefHash !== serviceBodyHash(acceptedBrief.data)
      || input.qualityVersion !== 1 || input.contentVersion !== 1 || input.finalizationVersion !== 3
      || input.repairFeedback !== undefined
      || input.goal !== acceptedBrief.data.goal || input.language !== acceptedBrief.data.language
      || !Array.isArray(input.allowedPublishers) || input.allowedPublishers.length === 0
      || input.allowedPublishers.some((key) => typeof key !== 'string' || !allowedPublisherKeys.includes(key))) {
      return false;
    }
    return request.dataPolicy === 'GENERAL';
  }

  private isResearchLiteDispatchPayloadBound(
    request: AiCapabilityRequest,
    journal: z.infer<typeof researchExecutionJournalV2Schema>,
    allowedPublisherKeys: readonly string[] | undefined,
    delegatedBinding: { packetHash: string; acceptedBriefHash: string } | undefined,
  ): boolean {
    const input = isRecord(request.input) ? request.input : undefined;
    const quality = journal.quality;
    const acceptedBrief = researchLiteAcceptedBriefV1Schema.safeParse(quality?.researchLiteBrief);
    const requestedBrief = researchLiteAcceptedBriefV1Schema.safeParse(input?.researchLiteBrief);
    const reportBrief = researchBriefV1Schema.safeParse(input?.brief);
    const plannedBrief = researchBriefV1Schema.safeParse(journal.plan?.brief);
    const selected = researchEvidenceV1Schema.array().safeParse(input?.selectedExcerpts);
    const targetsByEvidence = isRecord(input?.sourceTargets) ? input.sourceTargets : undefined;
    if (!input || !quality || !acceptedBrief.success || !requestedBrief.success || !reportBrief.success || !plannedBrief.success
      || !selected.success || !targetsByEvidence || !allowedPublisherKeys?.length || !delegatedBinding
      || delegatedBinding.packetHash !== acceptedBrief.data.packetHash
      || delegatedBinding.acceptedBriefHash !== serviceBodyHash(acceptedBrief.data)
      || serviceBodyHash(requestedBrief.data) !== serviceBodyHash(acceptedBrief.data)
      || serviceBodyHash(reportBrief.data) !== serviceBodyHash(plannedBrief.data)
      || reportBrief.data.objective !== acceptedBrief.data.goal || reportBrief.data.language !== acceptedBrief.data.language
      || reportBrief.data.goals.length !== Math.max(1, acceptedBrief.data.focusQuestions.length)
      || reportBrief.data.goals.some((goal, index) => goal.question !== (acceptedBrief.data.focusQuestions[index] ?? acceptedBrief.data.goal))
      || !Array.isArray(input.artifacts) || input.artifacts.length !== 0
      || input.goalContext !== undefined || input.draft !== undefined || input.draftText !== undefined || input.review !== undefined
      || input.repairFeedback !== undefined || input.finalizationVersion !== 3 || input.contentVersion !== 1 || input.qualityVersion !== 1
      || selected.data.length === 0 || selected.data.length > 8
      || new Set(selected.data.map(item => item.evidenceId)).size !== selected.data.length
      || input.stepId !== undefined && input.stepId !== 'report-synth' || !Array.isArray(input.subQuestions)) {
      return false;
    }
    const criterionConfig = acceptedBrief.data.criterionEvidenceV2;
    if ((quality.methodVersion === 'criterion-evidence-v2') !== Boolean(criterionConfig)
      || (quality.methodVersion === 'criterion-evidence-v2') !== Boolean(quality.criterionEvidenceV2)
      || criterionConfig && (!isResearchCriterionEvidenceV2ConfigValid(criterionConfig)
        || serviceBodyHash(criterionConfig) !== serviceBodyHash(quality.criterionEvidenceV2))) return false;
    if (criterionConfig && (input.criterionEvidenceV2PacketHash !== quality.criterionEvidenceV2PacketHash
      || !input.criterionEvidenceV2PacketHash || !selected.success
      || (() => {
        const packet = buildCriterionEvidenceV2VerifierPacket({ config: criterionConfig, evidence: selected.data,
          allowedPublisherKeys, asOf: typeof input.asOf === 'string' ? input.asOf : '' });
        return !packet || hashCriterionEvidencePacket(packet) !== input.criterionEvidenceV2PacketHash;
      })())) return false;

    const evidenceById = new Map(journal.evidenceRefs.map(item => [item.evidenceId, item]));
    const plannedTargetIds = new Set(plannedBrief.data.targets?.map(target => target.targetId) ?? []);
    if (plannedTargetIds.size !== (plannedBrief.data.targets?.length ?? 0)) return false;
    for (const item of selected.data) {
      const persisted = evidenceById.get(item.evidenceId);
      const targetIds = targetsByEvidence[item.evidenceId];
      const expectedTargets = quality.sourceTargets?.[item.evidenceId];
      if (!persisted || persisted.stale || !isResearchEvidenceProviderExportable(persisted, this.now(), allowedPublisherKeys)
        || serviceBodyHash(persisted) !== serviceBodyHash(item)
        || !Array.isArray(targetIds) || !targetIds.length || !Array.isArray(expectedTargets)
        || serviceBodyHash(targetIds) !== serviceBodyHash(expectedTargets)
        || targetIds.some(id => typeof id !== 'string' || !plannedTargetIds.has(id))) return false;
    }
    const expectedSourceTargets = Object.fromEntries(selected.data.map(item => [item.evidenceId, quality.sourceTargets?.[item.evidenceId]]));
    return serviceBodyHash(targetsByEvidence) === serviceBodyHash(expectedSourceTargets)
      && serviceBodyHash(input.subQuestions ?? null) === serviceBodyHash(journal.plan?.subQuestions ?? null)
      && (input.unapprovedCandidateDomains === undefined
        || serviceBodyHash(input.unapprovedCandidateDomains) === serviceBodyHash(quality.unapprovedCandidateDomains))
      && input.goal === acceptedBrief.data.goal && input.language === acceptedBrief.data.language
      && request.dataPolicy === 'GENERAL';
  }

  private isV4RepairPayloadBound(
    journal: z.infer<typeof researchExecutionJournalV2Schema>,
    requestInput: Record<string, unknown> | undefined,
    currentStep: z.infer<typeof researchExecutionJournalV2Schema>['steps'][string] | undefined,
  ): boolean {
    const quality = journal.quality;
    const authorization = quality?.repairAuthorization;
    const synthStep = journal.steps['report-synth'];
    const repairStepCount = Object.keys(journal.steps).filter((stepId) => stepId.startsWith('report-repair')).length;
    const settledSynthesis = quality?.settledResults.filter((item) => item.stepId === 'report-synth') ?? [];
    const lastFailureCode = authorization?.code === 'EMPTY_CONTENT' ? 'EMPTY_CONTENT' : 'VALIDATION_FAILURE';
    if (!authorization || !quality || quality.repairsUsed !== 1 || journal.resultCandidate !== null
      || currentStep?.stepId !== 'report-repair' || currentStep.status !== 'CLAIMED' || !currentStep.currentIntent
      || currentStep.currentIntent.stepId !== 'report-repair' || repairStepCount !== 1
      || synthStep?.status !== 'SETTLED' || settledSynthesis.length !== 1
      || quality.lastFailure?.stage !== 'SYNTHESIS' || quality.lastFailure.code !== lastFailureCode) return false;

    const sourceResult = settledSynthesis[0]!.result;
    if (serviceBodyHash(sourceResult) !== authorization.sourceResultHash) return false;
    const parsedResult = researchQualityStepResultV1Schema.safeParse(sourceResult);
    if (!parsedResult.success) return false;
    if ('failure' in parsedResult.data) {
      if (parsedResult.data.failure.stage !== 'SYNTHESIS' || parsedResult.data.failure.code !== authorization.code) return false;
    } else if (!('reportText' in parsedResult.data) || authorization.code !== 'VALIDATION_FAILURE') {
      return false;
    }

    const expectedFeedback = `Technical validation rejected report-synth output ${authorization.sourceResultHash} (${authorization.code}); correct only section or citation validity.`;
    const feedback = requestInput?.repairFeedback;
    return Array.isArray(feedback) && feedback.length === 1 && feedback[0] === expectedFeedback;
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
    researchLiteBinding?: { packetHash: string; inputHash: string; acceptedBriefHash: string },
  ): Promise<void> {
    if (!['research.plan.v2', 'research.next-action.v1', 'research.analyze.v2', 'research.synthesize.v1',
      'research.synthesize.v2', 'research.review.v1'].includes(request.inputSchema)) {
      throw new AiCapabilityError('UNAVAILABLE');
    }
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
    const isFinalizationV1 = qualityBounds?.boundsVersion === RESEARCH_QUALITY_BOUNDS_V4.boundsVersion;
    const isFinalizationV2 = parsedJournal.success && parsedJournal.data.quality?.finalizationVersion === 2;
    const isResearchLite = parsedJournal.success && parsedJournal.data.quality?.finalizationVersion === 3;
    const finalizationVersion = isResearchLite ? 3 : isFinalizationV2 ? 2 : isFinalizationV1 ? 1 : undefined;
    const linkedRequestId = (row: { requestId: string; routingSnapshot?: unknown }) => {
      const snapshot = isRecord(row.routingSnapshot) ? row.routingSnapshot : undefined;
      return typeof snapshot?.fallbackRootRequestId === 'string' ? snapshot.fallbackRootRequestId : row.requestId;
    };
    const rootRequestId = linkedRequestId(requestRow);
    const matchingStep = parsedJournal.success
      ? Object.values(parsedJournal.data.steps).find((step) => step.currentIntent?.requestId === rootRequestId)
      : undefined;
    const currentIntent = matchingStep?.currentIntent;
    const requestInput = isRecord(request.input) ? request.input : undefined;
    const requestQualityVersion = requestInput?.qualityVersion;
    const requestContentVersion = requestInput?.contentVersion;
    const requestFinalizationVersion = requestInput?.finalizationVersion;
    const requestPhase = request.inputSchema === 'research.plan.v2' ? 'PLAN'
      : request.inputSchema === 'research.next-action.v1' ? 'DECIDE'
        : request.inputSchema === 'research.analyze.v2' ? 'ANALYZE' : 'SYNTH';
    const isReviewRequest = request.inputSchema === 'research.review.v1';
    const reviewStepId = currentIntent?.stepId;
    const demoStepMatches = requestPhase === 'PLAN' ? reviewStepId === 'plan-1'
      : requestPhase === 'ANALYZE' ? reviewStepId === 'analyze-1'
        || reviewStepId === 'analyze-gap-1' && Boolean(parsedJournal.success && parsedJournal.data.quality?.gapResearchUsed
          && parsedJournal.data.steps['analyze-1']?.status === 'SETTLED')
        : request.inputSchema === 'research.synthesize.v2' && reviewStepId === 'report-synth';
    const demoEvidenceBound = !isFinalizationV2 || !parsedJournal.success || requestPhase !== 'ANALYZE' || (() => {
      const refs = researchEvidenceV1Schema.array().safeParse(requestInput?.evidenceRefs);
      const sourceTargets = isRecord(requestInput?.sourceTargets) ? requestInput.sourceTargets : undefined;
      const quality = parsedJournal.data.quality;
      return Boolean(sourceTargets && refs.success && refs.data.length
        && serviceBodyHash(requestInput?.brief ?? null) === serviceBodyHash(quality?.brief ?? null)
        && Object.keys(sourceTargets).length === refs.data.length
        && new Set(refs.data.map(item => item.evidenceId)).size === refs.data.length
        && refs.data.every(item => {
          const snapshot = parsedJournal.data.evidenceRefs.find(evidence => evidence.evidenceId === item.evidenceId);
          const targets = quality?.sourceTargets?.[item.evidenceId];
          return snapshot && targets?.length && !snapshot.stale
            && isResearchEvidenceProviderExportable(snapshot, this.now(), APPROVED_PUBLISHER_SCOPE_V2)
            && serviceBodyHash(snapshot) === serviceBodyHash(item)
            && serviceBodyHash(sourceTargets[item.evidenceId] ?? []) === serviceBodyHash(targets);
        }));
    })();
    const isReviewOrRefineStep = reviewStepId?.startsWith('report-review') || reviewStepId?.startsWith('report-refine');
    const isAllowedV4FinalizationStep = reviewStepId === 'report-synth' || reviewStepId === 'report-repair';
    const hasV4DraftOrReviewPayload = requestInput?.draft !== undefined || requestInput?.draftText !== undefined || requestInput?.review !== undefined;
    const hasInvalidV4RepairPayload = reviewStepId === 'report-synth' && requestInput?.repairFeedback !== undefined
      || reviewStepId === 'report-repair' && (!parsedJournal.success
        || !this.isV4RepairPayloadBound(parsedJournal.data, requestInput, matchingStep));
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
      || requestFinalizationVersion !== finalizationVersion || currentIntent.finalizationVersion !== finalizationVersion
      || finalizationVersion !== undefined && (requestContentVersion !== 1 || currentIntent.contentVersion !== 1)
      || (isFinalizationV2 || isResearchLite) !== (task.sourcePolicyVersion === PUBLISHER_INDEX_POLICY_VERSION_V2)
      || isFinalizationV2 && (!demoStepMatches || !demoEvidenceBound || isReviewRequest
        || hasV4DraftOrReviewPayload || requestInput?.repairFeedback !== undefined
        || parsedJournal.data.resultCandidate !== null || requestRow.provider !== 'deepseek')
      || isResearchLite && (
        !(
          (requestPhase === 'SYNTH' && reviewStepId === 'report-synth'
            && (qualityBounds?.boundsVersion === RESEARCH_QUALITY_BOUNDS_V6.boundsVersion
              || qualityBounds?.boundsVersion === RESEARCH_QUALITY_BOUNDS_V7.boundsVersion))
          || (requestPhase === 'PLAN' && reviewStepId === 'plan-1'
            && qualityBounds?.boundsVersion === RESEARCH_QUALITY_BOUNDS_V7.boundsVersion
            && !parsedJournal.data.quality?.criterionEvidenceV2)
        )
        || !researchLiteBinding
        || isReviewRequest || hasV4DraftOrReviewPayload || requestInput?.repairFeedback !== undefined
        || parsedJournal.data.resultCandidate !== null || requestRow.provider !== 'deepseek')
      || isFinalizationV1 && (isReviewRequest || isReviewOrRefineStep || hasV4DraftOrReviewPayload
        || parsedJournal.data.resultCandidate !== null
        || parsedJournal.data.quality?.review !== undefined || refinementsUsed !== 0
        || requestPhase === 'SYNTH' && (!isAllowedV4FinalizationStep || hasInvalidV4RepairPayload))
      || parsedJournal.data.qualityVersion !== currentIntent.qualityVersion
      || currentIntent.qualityVersion !== requestQualityVersion
      || (requestQualityVersion !== 1 && requestInput?.brief !== undefined)
      || (isQuality && requestPhase === 'SYNTH'
        && !this.isResearchQualityDispatchPayloadBound(request, parsedJournal.data,
          isFinalizationV2 || isResearchLite ? APPROVED_PUBLISHER_SCOPE_V2 : vibiAuthorization?.allowedPublisherKeys,
          isResearchLite ? researchLiteBinding : undefined))
      || (isResearchLite && requestPhase === 'PLAN'
        && !this.isResearchLitePlanDispatchPayloadBound(request, parsedJournal.data, APPROVED_PUBLISHER_SCOPE_V2, researchLiteBinding))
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
      || !['groq', 'deepseek', 'openai-compatible', ...((vibiAuthorization || !process.env.NEXEDU_VIBI_RESEARCH_GRANT_JSON) ? ['vibi'] : [])].includes(requestRow.provider ?? '')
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
      ? Math.min((isFinalizationV2 || isResearchLite) && requestPhase === 'PLAN' ? 6_000 : qualityBounds!.maxPackedInputTokens, profileInputLimit)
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
      requiresCount: false,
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
        const settledWithoutUsage = ledgerAttempt.dispatchState === 'SETTLED'
          && typeof ledgerAttempt.outcome === 'string'
          && ledgerAttempt.outcome.includes('USAGE=UNREPORTED_NONZERO_POSSIBLE');
        if (typeof reservedInput !== 'number' || !Number.isSafeInteger(reservedInput) || reservedInput < 0
          || typeof reservedOutput !== 'number' || !Number.isSafeInteger(reservedOutput) || reservedOutput < 0
          || observedInput !== null && observedInput !== undefined && (!Number.isSafeInteger(observedInput) || observedInput < 0)
          || observedOutput !== null && observedOutput !== undefined && (!Number.isSafeInteger(observedOutput) || observedOutput < 0)
          || (!settledWithoutUsage && ledgerAttempt.dispatchState === 'SETTLED' && (observedInput === null || observedInput === undefined
            || observedOutput === null || observedOutput === undefined))) throw new AiCapabilityError('UNAVAILABLE');
        if (Math.max(reservedInput, observedInput ?? 0) > packedInputLimit) throw new AiCapabilityError('UNAVAILABLE');
        inputTokens += ledgerAttempt.dispatchState === 'SETTLED'
          ? (observedInput ?? reservedInput)
          : Math.max(reservedInput, observedInput ?? 0);
        outputTokens += ledgerAttempt.dispatchState === 'SETTLED'
          ? (observedOutput ?? reservedOutput)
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
      const authority = await tx.aiRuntimeAuthority.findUnique({
        where: { id: 'ai' },
        select: { generation: true, state: true, capacityRevision: true },
      });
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
          const authority = await tx.aiRuntimeAuthority.findUnique({
        where: { id: 'ai' },
        select: { generation: true, state: true, capacityRevision: true },
      });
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

  private scopeLimits(row: any, profile: ProviderProfile): ScopeLimit[] {
    if (row.callerService === VIBI_QUALIFICATION_CALLER) {
      const grantId = isRecord(row.routingSnapshot) ? row.routingSnapshot.vibiQualificationGrantId : undefined;
      if (typeof grantId !== 'string') throw new AiCapabilityError('FORBIDDEN');
      return [{ scopeKey: `qualification:vibi:${grantId}`, limit: profile.pricing.globalDailyUsdMicros }];
    }
    const budgetVersion = profile.routingGroup ? AI_POLICY.operator.budget.pricingVersion : profile.pricing.version;
    const scopes: ScopeLimit[] = [
      { scopeKey: `global:${budgetVersion}`, limit: null },
      { scopeKey: profile.canonicalRoute ? `account:${profile.accountAlias}:${budgetVersion}` : `project:${profile.projectId}:${profile.model}:${budgetVersion}`, limit: null },
    ];
    const learnerCapability = row.capability === 'operator-decision' || row.capability === 'companion-text';
    if (learnerCapability && row.callerService !== GROQ_QUALIFICATION_CALLER && row.callerService !== VIBI_QUALIFICATION_CALLER) {
      const actorHash = typeof row.ownerResourceRef === 'string' ? /(?:^|:)actor-([a-f0-9]{64})$/u.exec(row.ownerResourceRef)?.[1] : undefined;
      if (!actorHash) throw new AiCapabilityError('UNAVAILABLE');
    } else {
      const ownerScope = resourceScope(row.ownerResourceRef, row.capability as AiCapability, profile.pricing.version, profile.pricing.actorDailyUsdMicros);
      if (ownerScope) scopes.push({ scopeKey: ownerScope.key, limit: null });
    }
    return (profile.provider === 'deepseek' || profile.provider === 'vibi' || profile.provider === 'openai-compatible')
      && profile.eligibilityState === 'ENABLED'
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
    const remainingMs = Math.max(2, Date.parse(request.deadlineAt) - this.now() - PROVIDER_SETTLEMENT_RESERVE_MS);
    const maxWait = Math.min(2_000, Math.max(1, Math.floor(remainingMs / 4)));
    const timeout = Math.max(1, Math.min(15_000, remainingMs - maxWait));
    await this.prisma.$transaction(async (tx) => {
      const authority = await tx.aiRuntimeAuthority.findUnique({
        where: { id: 'ai' },
        select: { generation: true, state: true, capacityRevision: true },
      });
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
    }, { maxWait, timeout });
    return { day, amount, scopes };
  }

  private async releaseBudget(row: any, attempt: any, generation: number, budget: BudgetReservation): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const authority = await tx.aiRuntimeAuthority.findUnique({
        where: { id: 'ai' },
        select: { generation: true, state: true, capacityRevision: true },
      });
      if (!authority || authority.generation !== generation || authority.state === 'FROZEN') throw new AiCapabilityError('UNAVAILABLE');
      for (const scope of budget.scopes) await tx.aiProviderDailyUsage.update({ where: { scopeKey_day: { scopeKey: scope.scopeKey, day: budget.day } },
        data: { reservedUsdMicros: { decrement: budget.amount } } });
    });
  }

  private async settleBudget(row: any, attempt: any, generation: number, budget: BudgetReservation, actual: bigint,
    extracted: ExtractedProviderResult, responseHash: string, rateLimit?: string, accountingLimitExceeded = false,
    usageObserved = true, outcomeOverride?: string, costAnomaly = false,
    failureDiagnostic?: AiProviderFailureDiagnosticCode): Promise<void> {
    if (extracted.reportedCostStatus === 'MALFORMED') {
      await this.holdProviderUsageUnknown(row, attempt, generation, budget,
        new OpenAiCompatibleProviderError('GENERATE', 'MALFORMED_RESPONSE', 200, 'SENT', extracted.usage,
          extracted.providerRequestId, undefined, undefined, 'MALFORMED', 'COST_MALFORMED'), responseHash);
      return;
    }
    await this.prisma.$transaction(async (tx) => {
      const authority = await tx.aiRuntimeAuthority.findUnique({
        where: { id: 'ai' },
        select: { generation: true, state: true, capacityRevision: true },
      });
      if (!authority || authority.generation !== generation || authority.state === 'FROZEN') throw new AiCapabilityError('UNAVAILABLE');
      for (const scope of budget.scopes) await tx.aiProviderDailyUsage.update({ where: { scopeKey_day: { scopeKey: scope.scopeKey, day: budget.day } },
        data: { reservedUsdMicros: { decrement: budget.amount }, actualUsdMicros: { increment: actual } } });
      const tokenMeta = `${extracted.tokenDetails?.cachedTokens !== undefined ? `|CACHED=${extracted.tokenDetails.cachedTokens}` : ''}`
        + `${extracted.tokenDetails?.reasoningTokens !== undefined ? `|REASONING=${extracted.tokenDetails.reasoningTokens}` : ''}`;
      const deepseekCost = row.provider === 'deepseek' || row.provider === 'openai-compatible'
        ? extracted.reportedCostStatus === 'REPORTED' ? 'REPORTED'
          : extracted.reportedCostStatus === 'MALFORMED' ? 'MALFORMED'
            : actual > 0n ? 'ESTIMATED' : 'MISSING'
        : undefined;
      const accountingCertainty: AiAccountingCertainty =
        extracted.reportedCostStatus === 'REPORTED' ? 'REPORTED'
          : extracted.reportedCostStatus === 'MALFORMED' ? 'MALFORMED'
            : row.routingSnapshot?.resolvedRoute && deepseekCost === 'MISSING' ? 'UNREPORTED_NONZERO_POSSIBLE'
            : 'ESTIMATED';
      const providerLabel = providerOutcomeLabel(row.provider);
      const usageMarker = usageObserved ? '' : '|USAGE=UNKNOWN';
      const outcome = outcomeOverride ?? ((deepseekCost ? `SETTLED|${providerLabel}|COST=${deepseekCost}|ACCOUNTING=${accountingCertainty}${accountingLimitExceeded ? '|LIMIT_EXCEEDED' : ''}${rateLimit ? `|${rateLimit}` : ''}${tokenMeta}`
        : row.provider === 'groq' && extracted.reportedCostStatus === 'MALFORMED'
        ? 'GROQ_COST_MALFORMED_UNRECONCILED'
        : row.provider === 'vibi' && accountingLimitExceeded ? 'VIBI_ACCOUNTING_LIMIT_EXCEEDED'
            : row.provider === 'vibi' ? `SETTLED|VIBI|COST=${extracted.reportedCostStatus === 'MALFORMED' ? 'MALFORMED'
              : extracted.reportedCostStatus === 'REPORTED' ? 'REPORTED' : 'ESTIMATED'}|ACCOUNTING=${accountingCertainty}${rateLimit ? `|${rateLimit}` : ''}${tokenMeta}`
              : rateLimit ? `SETTLED|GROQ|${rateLimit}|ACCOUNTING=${accountingCertainty}${tokenMeta}` : `SETTLED|ACCOUNTING=${accountingCertainty}${tokenMeta}`) + usageMarker);
      const updated = await tx.aiProviderAttempt.updateMany({ where: { id: attempt.id, dispatchState: 'DISPATCHING' }, data: {
        dispatchState: 'SETTLED', observedInputTokens: usageObserved ? extracted.usage.inputTokens : null,
        observedOutputTokens: usageObserved ? extracted.usage.outputTokens : null,
        observedUsdMicros: deepseekCost === 'MISSING' || deepseekCost === 'MALFORMED' ? null : actual,
        responseHash, providerRequestId: extracted.providerRequestId ?? null,
        outcome: `${outcome}${failureDiagnostic ? `|PROVIDER_FAILURE=MALFORMED_RESPONSE|DIAG=${failureDiagnostic}` : ''}${costAnomaly && !outcome.includes('|COST_ANOMALY=UNRECONCILED')
          ? '|COST_ANOMALY=UNRECONCILED' : ''}`,
        settledAt: new Date(this.now()),
      } });
      if (!updated.count) throw new AiCapabilityError('UNAVAILABLE');
    });
    const createdMs = attempt.createdAt instanceof Date ? attempt.createdAt.getTime() : Number.isFinite(Date.parse(attempt.createdAt)) ? Date.parse(attempt.createdAt) : undefined;
    const attemptOutcome = outcomeOverride || costAnomaly || failureDiagnostic ? 'failed' : 'settled';
    recordAiProviderAttempt(row.provider, attemptOutcome, createdMs !== undefined ? Math.max(0, (this.now() - createdMs) / 1000) : undefined);
  }

  private async holdProviderUsageUnknown(row: any, attempt: any, generation: number, budget: BudgetReservation,
    error: OpenAiCompatibleProviderError, responseHash?: string,
    accountingCertainty: 'UNREPORTED_NONZERO_POSSIBLE' | 'UNREPORTED_CONSERVATIVE_HOLD' = 'UNREPORTED_CONSERVATIVE_HOLD'): Promise<void> {
    const actualUsdMicros = error.reportedCostStatus === 'REPORTED' ? error.actualUsdMicros : undefined;
    const vibi = row.provider === 'vibi';
    const providerLabel = providerOutcomeLabel(row.provider);
    const overload = error.providerStatus === 503;
    const usageMarker = error.usage ? 'OBSERVED' : accountingCertainty === 'UNREPORTED_NONZERO_POSSIBLE' ? 'UNREPORTED_NONZERO_POSSIBLE' : 'UNKNOWN';
    await this.prisma.$transaction(async (tx) => {
      const authority = await tx.aiRuntimeAuthority.findUnique({
        where: { id: 'ai' },
        select: { generation: true, state: true, capacityRevision: true },
      });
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
        dispatchState: 'UNKNOWN', observedInputTokens: error.usage?.inputTokens ?? null,
        observedOutputTokens: error.usage?.outputTokens ?? null,
        ...(actualUsdMicros !== undefined ? { reservedUsdMicros: 0n, observedUsdMicros: actualUsdMicros } : {}),
        ...(responseHash ? { responseHash } : {}), ...(error.providerRequestId ? { providerRequestId: error.providerRequestId } : {}),
        outcome: `GENERATE_${providerLabel}_${error.category}_HTTP_${error.providerStatus ?? 'NONE'}`
          + `|ORIGIN=${error.errorOrigin}|CERTAINTY=${error.dispatchCertainty}|USAGE=${usageMarker}`
          + `|COST=${error.reportedCostStatus}|ACCOUNTING=${accountingCertainty}`
          + (error.malformedDetail ? `|DIAG=${error.malformedDetail}` : '')
          + (error.providerStatus === 429 || overload
            ? `|RETRY_UNTIL=${this.now() + (error.retryAfterMs ?? (overload ? 30_000 : 60_000))}` : '')
          + (error.reportedCostStatus === 'MALFORMED'
            || vibi && actualUsdMicros !== undefined && actualUsdMicros > budget.amount ? '|COST_ANOMALY=UNRECONCILED' : ''),
        settledAt: new Date(this.now()),
      } });
      if (!updated.count) throw new AiCapabilityError('UNAVAILABLE');
    });
    const createdMs = attempt.createdAt instanceof Date ? attempt.createdAt.getTime() : Number.isFinite(Date.parse(attempt.createdAt)) ? Date.parse(attempt.createdAt) : undefined;
    recordAiProviderAttempt(row.provider, 'unknown', createdMs !== undefined ? Math.max(0, (this.now() - createdMs) / 1000) : undefined);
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
class DispatchCapacityRace extends BudgetLimitError {}
