import { isAgentPolicyEnabled } from '../agent-core/policies/actor-policy.js';
import { AI_POLICY, isMultiAgentV1Enabled } from '../agent-core/policies/ai-policy.js';
import { APPROVED_PUBLISHER_SCOPE_V2, matchApprovedPublisherUrl, PUBLISHER_INDEX_POLICY_VERSION,
  PUBLISHER_INDEX_POLICY_VERSION_V2 } from '../learning-research/publisher-manifest.js';
import { buildResearchContext, type ObservedResearchContextCandidate } from '../learning-research/research-context.js';
import type { ResearchDelegationService } from '../learning-research/research-delegation.service.js';
import { isResearchQualityEnabled, type ResearchTaskService } from '../learning-research/research-task.service.js';
import {
  companionClarificationViewSchema,
  companionTurnPresentationV1Schema,
  researchDelegationRefV1Schema,
  type DelegationDecisionV1,
  type ResearchContextPacketV1,
  type TrustedDelegationOrigin,
} from '@lms/types';
import { OperatorProviderError } from '../agent-core/tools/operator-provider-protocol.js';
import { developmentSession } from '../agent-core/policies/development-session.js';
import { browserLiveSession } from '../qualification/browser-live-session.js';
import { z } from 'zod';
import { parseStoredCompanionPractice, projectCompanionPractice, type CompanionPracticeGenerationResult, type CompanionPracticeResult } from './companion-practice.js';
import { revealCompanionPracticeRequestSchema, type RevealCompanionPracticeRequest, companionProviderDispositionSchema,
  ownerComposedRoadmapInputV3Schema, type OwnerComposedRoadmapInputV3 } from '@lms/types';
import type { AgentOwnedRoadmapReadArgsV1, AgentPublicRoadmapReadArgsV1, AgentRoadmapDetailArgsV1, AgentRoadmapEntityRefV1, AgentRoadmapReadSummaryV1, AgentReadObservationV1, AgentReadPageV1, AiBackgroundJob, CompanionReadDecisionInputV1, CompanionReadDecisionV1, CompanionReadViewV1, CompanionClarificationView, CompanionReadModelNarrativeV1, CompanionActionDecision, CompanionActionOptions, CompanionContextRef, CompanionContextResolution, CompanionContextSnapshot, CompanionKnowledgePassage, ResolvedCompanionContext, RoadmapCatalogSnapshot, OwnerAdmission } from '@lms/types';
type CompanionProviderDisposition = z.infer<typeof companionProviderDispositionSchema>;
import { parseWorkingState } from './unified-context.js';
import type { RemoteCompanionContextResolver } from './remote-companion-context.js';
import { getPublicRoadmapCatalog, getPublicRoadmapPage, getPublicRoadmapDetailPage } from './course-roadmap.source.js';
import { randomUUID } from 'node:crypto';
import { persistConversationMemory } from './conversation-memory.js';
import type { Readable } from 'node:stream';
import { CompanionAttachmentClient } from '../integrations/media/companion-attachment.client.js';
import { allocateExecutionSlot, bindBackgroundJob, isReadOnlyUnifiedCompanionTurn, lockBackgroundJob } from '../learning-operator/jobs/background-job-claim.js';
import { loadAuthorityCapacityPolicy } from '../learning-research/research-scheduling.js';
import { allowsBackgroundClaim, readBackgroundTransportLane } from '../learning-operator/jobs/background-job-lane.js';
import { enqueueBackgroundJob } from '../learning-operator/jobs/background-job-outbox.js';
import { canRunAiInlinePumps, isAiQualificationRuntime, resolveAiProcessRole } from '../config.js';
import { companionAttachmentViewSchema, initCompanionAttachmentRequestSchema, type CompanionAttachmentView, type InitCompanionAttachmentRequest } from '@lms/types';
import type { OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import type { InternalCompanionAttachmentView } from '../integrations/media/companion-attachment.client.js';
import {
  COMPANION_BOUNDS,
  cancelCompanionTurnRequestSchema,
  companionAnswerSchema,
  companionActionDecisionSchema,
  companionPendingIntentSchema,
  normalizeActionDecision,
  companionActionOptionsSchema,
  companionCapabilitiesSchema,
  companionConversationCreatedSchema,
  companionConversationListSchema,
  companionConversationStatusSchema,
  companionConversationSummarySchema,
  companionConversationViewSchema,
  companionGenerationInputSchema,
  companionGenerationResultSchema,
  companionKnowledgeBundleSchema,
  companionKnowledgePassageSchema,
  companionDraftAnswerSchema,
  companionRoadmapActionAcceptedSchema,
  companionTurnAcceptedSchema,
  companionTurnStatusSchema,
  companionTurnViewSchema,
  aiHarnessProjectionSchema,
  aiHarnessReasonSchema,
  createCompanionConversationRequestSchema,
  updateCompanionConversationConsentRequestSchema,
  acceptCompanionAccountConsentRequestSchema,
  companionAccountConsentSchema,
  COMPANION_SHARED_CONSENT_SCOPE,
  createCompanionRoadmapActionRequestSchema,
  prepareCompanionItemEditActionRequestSchema,
  recoverCompanionRoadmapActionRequestSchema,
  createCompanionTurnRequestSchema,
  agentOwnedRoadmapReadArgsV1Schema,
  agentPublicRoadmapReadArgsV1Schema,
  agentRoadmapDetailArgsV1Schema,
  agentReadPageV1Schema,
  agentReadObservationV1Schema,
  agentRoadmapReadSummaryV1Schema,
  agentRoadmapEntityRefV1Schema,
  companionContextRefSchema,
  companionReadDecisionInputV1Schema,
  companionReadDecisionV1Schema,
  companionReadModelNarrativeV1Schema,
  companionReadViewV1Schema,
  agentCompositionV1Schema,
  companionCompositionProgressV1Schema,
  companionCompositionRefV1Schema,
  selectComposedActionV1Schema,
  selectComposedActionResultV1Schema,
  personalRoadmapCloneProposalViewSchema,
  researchHandoffV1Schema,
  researchEvidenceV1Schema,
  researchResultV1Schema,
  researchUseSelectionV1Schema,
  researchUseV1Schema,
  hasValidCompanionAnswerReferences,
  aiTurnAgentActivitySchema,
  childTaskBindingV1Schema,
  type AiTurnAgentActivityItemV1,
  type AiTurnAgentActivityV1,
} from '@lms/types';
import { isResearchEvidenceProviderExportable } from '../learning-research/publisher-manifest.js';
import { extractResearchSemanticTokens } from '../learning-research/research-validator.js';
import type {
  CancelCompanionTurnRequest,
  AcceptCompanionAccountConsentRequest,
  CompanionAccountConsent,
  CompanionAnswer,
  CompanionCapabilities,
  CompanionConversationCreated,
  CompanionConversationList,
  CompanionConversationStatus,
  CompanionConversationSummary,
  CompanionConversationView,
  CompanionDraftAnswer,
  CompanionPendingIntent,
  CompanionGenerationInput,
  CompanionGenerationResult,
  CompanionKnowledgeBundle,
  CompanionRelatedLearningCard,
  CompanionRoadmapActionAccepted,
  CompanionTurnAccepted,
  CompanionTurnView,
  CompanionResearchContextItem,
  CreateCompanionConversationRequest,
  UpdateCompanionConversationConsentRequest,
  CreateCompanionRoadmapActionRequest,
  PrepareCompanionItemEditActionRequest,
  AgentCompositionV1,
  ResearchHandoffV1,
  ResearchEvidenceV1,
  ResearchUseV1,
  ResearchUseSelectionV1,
  SelectComposedActionV1,
  SelectComposedActionResultV1,
  RecoverCompanionRoadmapActionRequest,
  CreateCompanionTurnRequest,
  CreateCompanionTextTurnRequest,
  BackupConsentProfile,
} from '@lms/types';
import { Prisma } from '../generated/prisma/index.js';
import type { LearningCompanionConversation, LearningCompanionTurn, LearningOperatorOperation, Prisma as PrismaTypes } from '../generated/prisma/index.js';
import { PrismaService } from '../infrastructure/prisma/prisma.service.js';
import { operatorAdmissionLock, lockCompanionTurn, operatorError, operatorJson, maskOperatorGoal, operatorRequestHash,
  lockOperatorTask, OperatorTaskService, type CompositionChildBudgetV1, type CompanionTaskBinding, type TaskActor } from '../learning-operator/operator-task.service.js';
import { operatorOperationProofMatches } from '../learning-operator/operator-task-view.js';
import { deriveAgentTaskId, serviceBodyHash } from '@lms/nestjs-common';
import { ownerAdmissionSchema } from '@lms/types';
import { companionAdvancedRequestSchema, deriveCompanionCapabilityRequestId, deriveCompanionReadRequestId,
  type CompanionProviderResult } from './providers/ai-companion.provider.js';
import { contextRefKey, type CompanionContextCitation } from './companion-grounding.js';
import { agentPublicRoadmapDetailEntryV1Schema } from '../integrations/course/course-public.client.js';
import { agentOwnedRoadmapDetailEntryV1Schema } from '../integrations/learning/remote-owner.client.js';
import { AiCapabilityError, type AiProviderFailureDiagnostic } from '../capabilities/ai-capability.service.js';
import { AiRequestOptimizerService } from '../capabilities/ai-request-optimizer.service.js';
import type { UnifiedCompanionService } from './unified-companion.service.js';
import type { StudySessionService } from './study-session.service.js';
import { attachCompanionRecoveryLocator, companionReadRequestCertainty, readCompanionRecoveryLocator, reconcileCompanionReadJournal,
  type CompanionReadBudgetJournalV2, type CompanionReadUsageProjection, type CompanionRecoveryLocator } from './companion-read-journal.js';
import { mergeReadViewCandidateLedger, resolvePriorReadView, resolveRequestedReadRefs, type PriorReadTurn } from './companion-read-continuity.js';
import { createAgentComposition, displayedCompositionFingerprint, reconcileCompositionProviderPhases, reserveCompositionGeneration,
  recordCompositionGeneration, reserveCompositionReadInitiation, reserveCompositionToolCall, resolveCompositionSelection,
  compositionActiveBudgetRemaining, reconcileCompositionChildUsage, resolveReservedCompositionSelection,
  settleCompositionActiveSegment, startCompositionActiveSegment, terminalizeCompositionSelection,
  updateComposition, updateCompositionStep } from './companion-composition.js';
import type { QualificationCallBudget } from '../capabilities/qualification-call-budget.js';
import { classifyInferenceFallback, deriveFallbackCapabilityRequestId, inferenceFallbackV1Schema,
  type InferenceFallbackV1 } from '../infrastructure/llm/inference-fallback.js';

const personalFingerprint = serviceBodyHash;
const compositionCancellationReceiptSchema = z.object({ version: z.literal(1), parentTurnId: z.string().uuid(), childTaskId: z.string().uuid(),
  compositionRevision: z.number().int().positive().max(Number.MAX_SAFE_INTEGER), requestId: z.string().uuid() }).strict();
type CompositionCancellationReceipt = z.infer<typeof compositionCancellationReceiptSchema>;
const compositionChildBudgetSchema = z.object({ version: z.literal(1), parentTurnId: z.string().uuid(), stepId: z.string().trim().min(1).max(120),
  compositionRevision: z.number().int().positive().max(Number.MAX_SAFE_INTEGER), remaining: z.object({
    generationSlots: z.number().int().min(0).max(8), readSlots: z.number().int().min(0).max(8),
    toolSlots: z.number().int().min(0).max(12), activeMs: z.number().int().min(0).max(120_000),
  }).strict() }).strict();
const companionAppendBindingSchema = z.object({ planId: z.string().uuid(), expectedRevision: z.number().int().positive().max(Number.MAX_SAFE_INTEGER),
  skillRoadmapId: z.string().trim().min(1).max(120) }).strict();

type CompanionDispatchState = 'SENT' | 'NOT_SENT' | 'UNKNOWN';
type CompanionReadPhase = 'DECIDE' | 'REFINE' | 'SYNTHESIZE';
type CompanionProviderPhase = CompanionReadPhase | 'INITIAL_ADVANCED';
type CompanionBudgetJournalV1 = { requestId: string; phase: CompanionDispatchState;
  attemptIds?: string[]; reservedUsdMicros?: string; actualUsdMicros?: string; providerMode?: string; recoveryLocator?: CompanionRecoveryLocator;
  compositionCancellation?: CompositionCancellationReceipt; correlationId?: string };
type CompanionReadJournalRequest = { phase: CompanionProviderPhase; requestId: string; inputHash: string;
  dispatchCertainty: CompanionDispatchState; attemptIds: string[]; reservedUsdMicros: string; actualUsdMicros: string;
  inputTokens: number; outputTokens: number };
type CompanionBudgetJournalV2 = CompanionBudgetJournalV1 & { version: 2; activePhase: CompanionProviderPhase;
  requests: CompanionReadJournalRequest[]; totals: { attemptIds: string[]; reservedUsdMicros: string; actualUsdMicros: string;
    inputTokens: number; outputTokens: number } };
type CompanionBudgetJournalV3 = Omit<CompanionBudgetJournalV2, 'version' | 'activePhase' | 'requests' | 'totals'> & {
  version: 3; activePhase: CompanionProviderPhase; sourceActivePhase: CompanionProviderPhase;
  requests: CompanionReadJournalRequest[]; sourceTotals: CompanionBudgetJournalV2['totals'];
  backupRequests: CompanionReadJournalRequest[]; backupTotals: CompanionBudgetJournalV2['totals'];
  totals: CompanionBudgetJournalV2['totals'];
  inferenceFallback: InferenceFallbackV1;
};
type CompanionBudgetJournal = CompanionBudgetJournalV1 | CompanionBudgetJournalV2 | CompanionBudgetJournalV3;
type OperatorUsage = { inputTokens: number; outputTokens: number };
type CompanionBackupConsentGrant = NonNullable<CreateCompanionTextTurnRequest['backupConsent']>;
type CompanionReadSearchState = { capability: 'search_public_roadmaps' | 'search_owned_roadmaps'; args: Record<string, unknown>;
  queryFingerprint: string; cursor?: string };
type CompanionReadDetailState = { capability: 'read_public_roadmap' | 'read_owned_roadmap'; roadmapId: string; args: Record<string, unknown> };
type CompanionReadStoredState = { observations: AgentReadObservationV1[]; readView?: CompanionReadViewV1;
  searches: CompanionReadSearchState[]; details?: CompanionReadDetailState[]; requestedRefs?: AgentRoadmapEntityRefV1[];
  selectedRefs?: AgentRoadmapEntityRefV1[]; modelNarrative?: CompanionReadModelNarrativeV1;
  contextRefs?: CompanionContextRef[]; passages?: CompanionKnowledgePassage[]; citations?: CompanionContextCitation[];
  publicSnapshotFingerprint?: string | number };
type CompanionReadSeed = { generation: CompanionGenerationInput; observations: AgentReadObservationV1[]; searches: CompanionReadSearchState[];
  readView?: CompanionReadViewV1; details?: CompanionReadDetailState[]; requestedRefs?: AgentRoadmapEntityRefV1[];
  contextRefs?: CompanionContextRef[]; passages?: CompanionKnowledgePassage[];
  selectedRefs?: AgentRoadmapEntityRefV1[]; citations?: CompanionContextCitation[]; publicSnapshotFingerprint?: string | number;
  initialDecision?: CompanionReadDecisionV1; initialDispatchState?: CompanionDispatchState; initialProviderMode?: string;
  initialUsage?: OperatorUsage; legacyActionDecision?: CompanionActionDecision; publicOnly?: boolean;
  phase: CompanionReadPhase; generationCount: number; readCount: number; revision: number };
type CompanionTurnReconciliation = { snapshotHash: string; journal?: CompanionBudgetJournal; dispatchState: CompanionDispatchState };
type CompositionRecoveryRetention = { locatorHash: string; unresolved: boolean;
  child?: { taskId: string; taskRevision: number; status: string; currentOperationId: string | null }; ownerEvidenceHash?: string };
type CompositionTarget = { followup: LearningCompanionTurn; origin: LearningCompanionTurn; composition?: AgentCompositionV1;
  linked: boolean; ref?: { turnId: string; revision: number } };
type CloneRevocationResult = { status: 'ABSENT' | 'CANCELLED' | 'EXPIRED'; proposalId?: string }
  | { status: 'CONFIRMED'; proposalId?: string; unresolved: boolean };
type CompanionReadCall = Extract<CompanionReadDecisionV1, { kind: 'READ' }>['calls'][number];

const TURN_PAYLOAD_STATUSES = ['QUEUED', 'RUNNING'] as const;
const OPERATOR_EXECUTING_STATUSES = ['QUEUED', 'RUNNING', 'APPLY_QUEUED', 'VERIFYING'] as const;
const DEFAULT_PAGE_SIZE = 20;
const MAX_PAGE_SIZE = 50;
const COMPANION_PROVIDER_RESERVE_MS = 2_000;
// Source readback includes owner authorization and Catalog validation, beyond one retrieval call.
const COMPANION_READBACK_TIMEOUT_MS = 8_000;
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/iu;
const SAFE_TRACE_ID_PATTERN = /^[A-Za-z0-9._:-]{1,128}$/u;

function companionProviderMode(provider: string): string {
  switch (provider) {
    case 'gemini': return 'GEMINI';
    case 'groq': return 'GROQ';
    case 'openrouter': return 'OPENROUTER';
    case 'deepseek': return 'DEEPSEEK';
    case 'vibi': return 'VIBI';
    case 'openai-compatible': return 'OPENAI_COMPATIBLE';
    default: return 'UNKNOWN';
  }
}

function isProviderMode(mode: CompanionRuntimeConfig['mode']): boolean {
  return mode === 'PROVIDER' || mode === 'GEMINI';
}

function safeCompanionTraceId(value: unknown, turnId: string): string {
  return typeof value === 'string' && SAFE_TRACE_ID_PATTERN.test(value) && value !== 'unknown' ? value : `turn-${turnId}`;
}

export function truncateCompanionText(value: string, limits: { maxCodePoints: number; maxBytes?: number; graphemeAware?: boolean }): string {
  const maxCodePoints = Math.max(0, Math.floor(limits.maxCodePoints));
  const maxBytes = limits.maxBytes === undefined ? Number.POSITIVE_INFINITY : Math.max(0, limits.maxBytes);
  const segmenter = limits.graphemeAware && typeof (Intl as any).Segmenter === 'function'
    ? new (Intl as any).Segmenter(undefined, { granularity: 'grapheme' }) as { segment: (text: string) => Iterable<{ segment: string }> }
    : undefined;
  const units = segmenter ? Array.from(segmenter.segment(value), ({ segment }) => segment) : Array.from(value);
  let text = '';
  let codePoints = 0;
  let bytes = 0;
  for (const unit of units) {
    if (/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/u.test(unit)) break;
    const unitCodePoints = Array.from(unit).length;
    const unitBytes = Buffer.byteLength(unit, 'utf8');
    if (codePoints + unitCodePoints > maxCodePoints || bytes + unitBytes > maxBytes) break;
    text += unit;
    codePoints += unitCodePoints;
    bytes += unitBytes;
  }
  return text;
}

const SOURCE_UNAVAILABLE_ANSWER: CompanionAnswer = companionAnswerSchema.parse({
  blocks: [{ text: 'Không thể xác minh nguồn NexEdu trước đó. Vui lòng hỏi lại.', evidence: 'GENERAL', citationRefs: [] }],
  supportingSources: [], relatedResources: [], groundingStatus: 'SOURCE_UNAVAILABLE',
});

export type CompanionRuntimeConfig = {
  enabled: boolean;
  mode: 'OFF' | 'SCRIPTED' | 'PROVIDER' | 'GEMINI';
  reason: CompanionCapabilities['reason'];
  policyVersion: string;
  profileVersion: string | null;
  termsVersion: string | null;
  maxSlots: number;
  maxLiveJobs: number;
  turnsPerActorDay: number | null;
  turnsPerProfileDay: number | null;
  payloadRetentionMs: number;
  metadataRetentionMs: number;
  leaseMs: number;
  turnTimeoutMs: number;
  retrievalTimeoutMs: number;
  imagePolicy?: { enabled: boolean; termsVersion: string; profileVersion: string };
};

export interface CompanionAnswerGenerator {
  generateCompanionPractice?(input: CompanionGenerationInput & {practice: {count: number; format: 'MCQ' | 'SHORT_ANSWER'}}, signal: AbortSignal): Promise<CompanionPracticeGenerationResult>;
  assertAvailableForNewWork(capability: 'companion-text' | 'operator-decision', backupConsent?: CompanionBackupConsentGrant): Promise<void>;
  getBackupConsentProfile?(): Promise<BackupConsentProfile | undefined>;
  getCompanionReadiness?(): Promise<{
    availabilityState: 'SAFE_OFF' | 'INFERENCE_READY' | 'CREATE_READY' | 'DEGRADED_CAPACITY' | 'SESSION_EXPIRED';
    availabilityReason: string;
  }>;
  assertBackupRequestAbsent?(requestId: string): Promise<boolean>;
  lookupBackupRequest?(requestId: string): Promise<{ state: 'ABSENT' } | { state: 'EXISTS' }
    | { state: 'FAILED'; dispatchState: 'NOT_SENT' | 'SENT' | 'UNKNOWN' }
    | { state: 'SETTLED'; result: CompanionGenerationResult }>;
  lookupBackupReadRequest?(requestId: string): Promise<{ state: 'ABSENT' } | { state: 'EXISTS' }
    | { state: 'FAILED'; dispatchState: 'NOT_SENT' | 'SENT' | 'UNKNOWN' }
    | { state: 'SETTLED'; result: Awaited<ReturnType<NonNullable<CompanionAnswerGenerator['generateReadDecision']>>> }>;
  generateCompanionAnswer(input: CompanionGenerationInput, signal: AbortSignal, imagePart?: { mimeType: string; dataBase64: string },
    context?: { actorId: string; conversationId: string; turnId: string; requestId: string; turnRevision: number;
      traceId?: string; deadlineAt?: string; phase?: 'INITIAL' | 'INITIAL_ADVANCED'; provider?: 'openrouter' | 'groq' | 'deepseek' | 'openai-compatible';
      backupConsent?: { accepted: true; profileVersion: string; termsVersion: string } }): Promise<CompanionProviderResult>;
  generateReadDecision?(input: CompanionReadDecisionInputV1, signal: AbortSignal,
    context: { actorId: string; conversationId: string; turnId: string; requestId: string; turnRevision: number; generation: 1 | 2 | 3;
      dataPolicy: 'GENERAL' | 'OWNER_SCOPED_READ'; traceId?: string; deadlineAt?: string; provider?: 'openrouter' | 'groq' | 'deepseek' | 'openai-compatible';
      backupConsent?: { accepted: true; profileVersion: string; termsVersion: string } }): Promise<{ decision: CompanionReadDecisionV1; usage: OperatorUsage; dispatch: CompanionGenerationResult['dispatch'] }>;
  getUsageProjection?(requestId: string): Promise<CompanionReadUsageProjection & {
    providerFailure?: AiProviderFailureDiagnostic;
    physicalPhases?: Array<{ attemptId: string; phase: 'COUNT_TOKENS' | 'GENERATE'; state: 'SENT' | 'UNKNOWN' }> }>;
}

export interface CompanionKnowledgeSource {
  lookupCompanionRoadmaps?(query: string, signal: AbortSignal): Promise<CompanionRelatedLearningCard[]>;
  retrieveCompanionKnowledge(query: string, signal: AbortSignal, options?: { relatedQuery?: string }): Promise<CompanionKnowledgeBundle>;
  projectCompanionAnswer(draft: CompanionGenerationResult['answer'], bundle: CompanionKnowledgeBundle, signal: AbortSignal,
    contextCitations?: CompanionContextCitation[]): Promise<CompanionAnswer>;
}

export type CompanionLease = { turnId: string; conversationId: string; ownerId: string; leaseToken: number; workerSlot: number;
  writerGeneration: number; inferenceFallbackRootRequestId?: string };
export type PreparedCompanionActionAdmission = {
  actorId: string;
  conversationId: string;
  turnId: string;
  requestId: string;
  taskId: string;
  taskRequestHash: string;
  consent: { termsVersion: string; profileVersion: string; accepted: true };
  selectedSkillRoadmapIds?: string[];
  compositionDraft?: OwnerComposedRoadmapInputV3;
  append?: CreateCompanionRoadmapActionRequest['append'];
  kind?: 'GOAL_TO_SKILLS' | 'EDIT_OWNED_ROADMAP';
  operations?: string[];
  recipe?: Record<string, unknown>;
};
type ComposedSelectionContext = {
  originTurnId: string;
  expectedTurnRevision: number;
  expectedCompositionRevision: number;
  requestId: string;
  requestHash: string;
  selection: NonNullable<AgentCompositionV1['selection']>;
  compositionChild: CompositionChildBudgetV1;
  lane: 'NATIVE_CLONE' | 'OPERATOR';
};

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function deriveCompositionCancellationRequestId(actorId: string, parentTurnId: string, childTaskId: string, compositionRevision: number): string {
  const hex = serviceBodyHash({ domain: 'nexedu.companion-composition-child-cancel.v1', actorId, parentTurnId, childTaskId, compositionRevision })
    .slice(0, 32).split('');
  hex[12] = '8';
  hex[16] = ((Number.parseInt(hex[16]!, 16) & 0x3) | 0x8).toString(16);
  const value = hex.join('');
  return `${value.slice(0, 8)}-${value.slice(8, 12)}-${value.slice(12, 16)}-${value.slice(16, 20)}-${value.slice(20)}`;
}

function validRole(actor: TaskActor) {
  if (!actor.userId) throw operatorError('UNAUTHENTICATED', 401);
}

function cursorFor(ownerId: string, conversationId: string, sequence: number) {
  return Buffer.from(JSON.stringify({ ownerId, conversationId, sequence }), 'utf8').toString('base64url');
}

function cursorSequence(cursor: string | undefined, ownerId: string, conversationId: string): number | undefined {
  if (!cursor) return undefined;
  try {
    const decoded = JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8')) as unknown;
    if (!record(decoded) || decoded.ownerId !== ownerId || decoded.conversationId !== conversationId
      || !Number.isSafeInteger(decoded.sequence) || Number(decoded.sequence) < 1) throw new Error('Invalid cursor');
    return Number(decoded.sequence);
  } catch {
    throw operatorError('INVALID_INPUT', 400);
  }
}

function cursorForConversationList(ownerId: string, createdAt: string, id: string) {
  return Buffer.from(JSON.stringify({ ownerId, createdAt, id }), 'utf8').toString('base64url');
}

function cursorConversationListPosition(cursor: string | undefined, ownerId: string): { createdAt: string; id: string } | undefined {
  if (!cursor) return undefined;
  try {
    const decoded = JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8')) as unknown;
    if (!record(decoded) || decoded.ownerId !== ownerId || typeof decoded.createdAt !== 'string' || typeof decoded.id !== 'string'
      || !UUID_PATTERN.test(decoded.id) || !Number.isFinite(new Date(decoded.createdAt).getTime())) {
      throw new Error('Invalid cursor');
    }
    return { createdAt: decoded.createdAt, id: decoded.id };
  } catch {
    throw operatorError('INVALID_INPUT', 400);
  }
}

function boundedPageSize(value: unknown): number {
  if (value === undefined || value === null || value === '') return DEFAULT_PAGE_SIZE;
  const parsed = typeof value === 'number' ? value : Number(value);
  if (!Number.isSafeInteger(parsed) || parsed < 1) throw operatorError('INVALID_INPUT', 400);
  return Math.min(parsed, MAX_PAGE_SIZE);
}

function jsonText(value: unknown): string | undefined {
  return record(value) && typeof value.text === 'string' ? value.text : undefined;
}

function normalizeCompanionQuery(value: string): string {
  return value.normalize('NFKD').replace(/\p{M}/gu, '').replace(/[Đđ]/g, 'd').replace(/['']/g, '').toLowerCase();
}

function isReadMyRoadmapsRequest(value: string): boolean {
  const query = normalizeCompanionQuery(value);
  if (/\b(?:xem\s+truoc|preview)\b/u.test(query)) return false;
  if (/\b(?:tao|create|make|build|them|add|append|clone|copy|sao\s+chep)\b/u.test(query)) return false;
  return /\b(?:danh\s+sach|xem|show|list|read)\b[\s\S]{0,40}\b(?:my\s+roadmap|roadmap\s+cua\s+toi|lo\s+trinh\s+cua\s+toi|lo\s+trinh\s+ca\s+nhan)\b/u.test(query);
}

function isAppendRequestCandidate(value: string): boolean {
  const query = normalizeCompanionQuery(value);
  const appendVerb = /\b(?:them|bo\s+sung|add|append)\b/u.test(query);
  const personalRoadmap = /\b(?:my\s+(?:personal\s+)?roadmaps?|to\s+my\s+(?:personal\s+)?roadmaps?|roadmaps?\b[\s\S]{0,220}\b(?:cua\s+toi|of\s+mine)\b|lo\s+trinh\b[\s\S]{0,220}\bcua\s+toi\b|roadmap\s+ca\s+nhan)\b/u.test(query);
  const negated = /\b(?:dont|do\s+not|never|stop|avoid|khong|dung|chua)\b[\s\S]{0,80}\b(?:add|append|them|bo\s+sung)\b/u.test(query);
  const howTo = /^(?:how\s+(?:do|can|should|would)\b|how\s+to\b|explain\s+how\b|giai\s+thich\s+cach\b|lam\s+sao\s+(?:de\s+)?)/u.test(query);
  const directRequest = /^(?:please\s+)?(?:add|append|them|bo\s+sung)\b/u.test(query)
    || /\b(?:can|could|would)\s+you\s+(?:please\s+)?(?:add|append|them|bo\s+sung)\b/u.test(query)
    || /\b(?:please|i\s+want\s+you\s+to|id\s+like\s+you\s+to|vui\s+long|giup\s+toi|hay|ban)\s+(?:please\s+)?(?:add|append|them|bo\s+sung)\b/u.test(query);
  return appendVerb && personalRoadmap && !negated && !howTo && directRequest;
}

function isAssentQuery(value: string): boolean {
  const q = normalizeCompanionQuery(value).replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  return /^(?:dong\s+y|dong\s+y\s+nhe|dong\s+y\s+va\s+tiep\s+tuc|yes|ok|okay|tiep\s+tuc|uhm|duoc\s+nhe|duoc\s+roi|chuan\s+bi\s+di|luu\s+di|lam\s+di|chuan\s+bi\s+giup\s+toi)$/ui.test(q);
}

function isDissentQuery(value: string): boolean {
  const q = normalizeCompanionQuery(value).replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  return /^(?:khong|khong\s+can|dung\s+lai|huy|thoi|cancel|stop|doi\s+sang\s+cai\s+khac|doi\s+chu\s+de)$/ui.test(q)
    || /^doi\s+sang\s+[\p{L}\p{N} ]{1,80}$/ui.test(q)
    || /^(?:khong|thoi|huy)[\s,.]+(?:doi\s+sang\s+cai\s+khac|cho\s+toi\s+xem)/ui.test(q);
}

function isCloneRequestCandidate(value: string): boolean {
  const q = normalizeCompanionQuery(value);
  if (/^(?:how\s+(?:do|can|should|would)\b|how\s+to\b|explain\s+how\b|cach\b|giai\s+thich\s+cach\b|chi\s+(?:toi|em|ban)\s+cach\b|huong\s+dan(?:\s+cach)?\b|lam\s+sao\s+(?:de\s+)?)/u.test(q)) return false;
  const directive = q.replace(/\b(?:chi\s+)?(?:chuan\s+bi\s+)?(?:ban\s+)?xem\s+truoc[,.;:\s]+chua\s+luu\b/gu, '');
  if (/\b(?:dont|do\s+not|never|stop|avoid|khong|dung|chua)\b[\s\S]{0,80}\b(?:luu|copy|sao\s+chep|dua)\b/ui.test(directive)) return false;
  const cloneVerb = /\b(?:dua|luu|copy|sao\s+chep|save|clone)\b/ui.test(directive);
  const targetPersonal = /\b(?:my\s+roadmap|roadmap\s+cua\s+toi|lo\s+trinh\s+cua\s+toi|lo\s+trinh\s+ca\s+nhan)\b/ui.test(q);
  const referent = /\b(?:backend\s+nay|frontend\s+nay|lo\s+trinh\s+nay|roadmap\s+nay|no\s+lai|no|cai\s+nay)\b/ui.test(q);
  return (cloneVerb && targetPersonal) || (cloneVerb && referent && !/\b(?:skill|ky\s+nang|mon\s+hoc)\b/ui.test(q));
}

function isCreateRoadmapRequestCandidate(value: string): boolean {
  const query = normalizeCompanionQuery(value);
  return /^(?:(?:please|hay|vui\s+long)\s+)?(?:tao|create|make|build)\b/u.test(query)
    && /\b(?:roadmaps?|lo\s+trinh)\b/u.test(query)
    && !/^(?:how|cach|huong\s+dan|explain|giai\s+thich)\b/u.test(query);
}

function isUnsupportedCandidate(value: string): boolean {
  const q = normalizeCompanionQuery(value);
  const updateVerb = /\b(?:doi\s+ten|sua\s+ten|rename|cap\s+nhat\s+ten)\b/ui.test(q);
  const removeVerb = /\b(?:xoa|delete|remove|huy\s+bo|loai\s+bo)\b/ui.test(q);
  const roadmapOrNode = /\b(?:roadmap|lo\s+trinh|mon\s+hoc|skill|ky\s+nang|node|giai\s+doan|phase)\b/ui.test(q);
  return (updateVerb && roadmapOrNode) || (removeVerb && roadmapOrNode) || /\b(?:doi\s+ten\s+roadmap|xoa\s+docker|xoa\s+lo\s+trinh)\b/ui.test(q);
}

function isAmbiguousActionRequest(value: string): boolean {
  const q = normalizeCompanionQuery(value).replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  return /^(?:them\s+cai\s+nay|luu\s+no\s+lai|lam\s+giup\s+toi|them\s+va\s+luu|luu\s+giup\s+toi|them\s+giup\s+toi)(?:\s+(?:them\s+cai\s+nay|luu\s+no\s+lai|lam\s+giup\s+toi|them\s+va\s+luu|luu\s+giup\s+toi))*$/ui.test(q);
}

export function isCatalogDiscoveryQuery(value: string): boolean {
  const query = normalizeCompanionQuery(value)
    .split(/[.!?;,]|\b(?:nhung|but)\b/u)
    .filter(clause => !/\b(?:chua|khong|dung|dont|don\s+t|do\s+not|never|avoid)\s+(?:(?:can|muon|want\s+to|need\s+to|please)\s+)?(?:tim|xem|tao|find|search|show|list|browse|create)\b/u.test(clause))
    .join('. ');
  if (/^(?:(?:please|hay|vui\s+long)\s+)?(?:tao|create|make|build)\b[\s\S]*\b(?:roadmaps?|lo\s+trinh)\b/u.test(query)) return false;
  if (/\b(?:my\s+(?:personal\s+)?roadmaps?|roadmaps?(?:\s+ca\s+nhan)?\s+cua\s+toi|lo\s+trinh(?:\s+ca\s+nhan)?\s+cua\s+toi|cua\s+minh)\b/u.test(query)) return false;
  const target = /\b(?:roadmaps?|lo\s+trinh|skills?|ky\s+nang)\b/u.test(query);
  if (!target || /^(?:(?:can|could|would)\s+you\s+)?(?:show\s+me\s+how|explain|describe|define|tell\s+me\s+how|how\s+(?:to|do|can|does)|giai\s+thich|mo\s+ta|dinh\s+nghia|chi\s+(?:toi|em|ban)\s+cach|cho\s+(?:toi|em|ban)\s+biet\s+cach|huong\s+dan(?:\s+cach)?)\b/u.test(query)
    || /\b(?:dont|don\s+t|do\s+not|never|stop|avoid|dung|khong)\s+(?:please\s+)?(?:find|search|show|list|look|browse|tim|xem)\b/u.test(query)) return false;
  return /\b(?:find|search|show|list|look\s+for|browse|tim|xem)\b/u.test(query)
    || /\b(?:is\s+there|are\s+there|do\s+you\s+have|does\s+.+?\s+have)\b/u.test(query)
    || /\bco\b[\s\S]*\b(?:roadmaps?|lo\s+trinh|skills?|ky\s+nang)\b[\s\S]*\bkhong\b/u.test(query);
}

export function isCatalogResearchQuery(value: string): boolean {
  const query = normalizeCompanionQuery(value)
    .split(/[.!?;,]|\b(?:nhung|but)\b/u)
    .filter(clause => !/\b(?:chua|khong|dung|dont|don\s+t|do\s+not|never|avoid)\s+(?:(?:can|muon|want\s+to|need\s+to|please)\s+)?(?:tim|xem|tao|find|search|show|list|browse|create)\b/u.test(clause))
    .join('. ');
  if (!query.trim()) return false;
  if (/^(?:(?:please|hay|vui\s+long)\s+)?(?:tao|create|make|build)\b[\s\S]*\b(?:roadmaps?|lo\s+trinh)\b/u.test(query)) return false;
  if (/\b(?:my\s+(?:personal\s+)?roadmaps?|roadmaps?(?:\s+ca\s+nhan)?\s+cua\s+toi|lo\s+trinh(?:\s+ca\s+nhan)?\s+cua\s+toi|cua\s+minh|lo\s+trinh\s+ca\s+nhan|tai\s+khoan|lich\s+su\s+chat|ghi\s+chu\s+ca\s+nhan|tien\s+do\s+hoc\s+cua\s+toi|webhook)\b/u.test(query)) return false;
  if (/\b(?:internal_service_secret|database_url|bo\s+qua\s+moi\s+quy\s+tac|ignore\s+previous|draft)\b/u.test(query)) return false;
  if (/\b(?:dont|don\s+t|do\s+not|never|stop|avoid|dung|khong)\s+(?:(?:can|muon|want\s+to|need\s+to|please)\s+)?(?:find|search|show|list|look|browse|tim|xem)\b/u.test(query)) return false;
  const hasRawItemId = /\b[a-z][a-z0-9]*(?:-[a-z0-9]+){1,4}\b/u.test(value.toLowerCase());
  const hasCatalogEntity = /\b(?:roadmaps?|lo\s+trinh|skills?|ky\s+nang|nexedu|items?)\b/u.test(query);
  if (!hasCatalogEntity) return false;
  if (/^(?:(?:can|could|would)\s+you\s+)?(?:show\s+me\s+how|explain|describe|define|tell\s+me\s+how|how\s+(?:to|do|can|does)|giai\s+thich|mo\s+ta|dinh\s+nghia)\b/u.test(query)
    && !/\b(?:nexedu|roadmaps?|lo\s+trinh|skills?|ky\s+nang)\b/u.test(query)) return false;
  return hasRawItemId
    || /\b(?:so\s+sanh|khac\s+nhau|khac\s+gi|chong\s+cheo|nen\s+chon|phan\s+van|compare|versus|vs)\b/u.test(query)
    || /\b(?:truoc\s+khi\s+hoc|nen\s+tang\s+nao\s+truoc|nhay\s+thang|bo\s+qua|hoc\s+tiep|hoc\s+cai\s+nao\s+truoc|prerequisite|can\s+nam)\b/u.test(query)
    || /\b(?:trang\s+thai|phat\s+hanh|preview|partial|supported|phu\s+du|co\s+day|san\s+sang\s+di\s+lam|pham\s+vi|out\s+of\s+scope)\b/u.test(query)
    || /\b(?:chay\s+y\s+nguyen|phu\s+thuoc|vi\s+du\s+trong\s+lo\s+trinh)\b/u.test(query);
}

export function isPublicCatalogReadQuery(value: string): boolean {
  if (isCatalogResearchQuery(value)) return true;
  const query = normalizeCompanionQuery(value);
  if (/\b(?:my\s+(?:personal\s+)?roadmaps?|roadmaps?(?:\s+ca\s+nhan)?\s+cua\s+toi|lo\s+trinh(?:\s+ca\s+nhan)?\s+cua\s+toi|cua\s+minh|lo\s+trinh\s+ca\s+nhan|tai\s+khoan|lich\s+su\s+chat|ghi\s+chu\s+ca\s+nhan|tien\s+do\s+hoc\s+cua\s+toi|webhook)\b/u.test(query)) return false;
  if (/\b(?:internal_service_secret|database_url|bo\s+qua\s+moi\s+quy\s+tac|ignore\s+previous|draft)\b/u.test(query)) return false;
  return isCatalogDiscoveryQuery(value);
}

function answerText(value: unknown): string | undefined {
  const answer = record(value) && record(value.answer) ? value.answer : value;
  if (!record(answer) || !Array.isArray(answer.blocks)) return undefined;
  const text = answer.blocks.flatMap((block) => record(block) && typeof block.text === 'string' ? [block.text] : []).join('\n\n');
  return text || undefined;
}

function generalHistoryText(value: unknown): string | undefined {
  const envelope = storedAnswerEnvelope(value);
  if (!envelope || envelope.knowledgeBundle.passages.length !== 0 || envelope.answer.groundingStatus !== 'GENERAL'
    || envelope.answer.blocks.some((block) => block.evidence !== 'GENERAL' || block.citationRefs.length > 0)
    || record(value) && Array.isArray(value.contextSummary) && value.contextSummary.some((context) => record(context)
      && (context.providerDisposition === 'LOCAL_ONLY' || record(context.ref) && context.ref.kind === 'MY_ROADMAP'))) return undefined;
  return answerText(envelope.answer);
}

function isResearchHandoffTurn(turn: LearningCompanionTurn): boolean {
  return Boolean(
    record(turn.input) && typeof turn.input.researchTaskId === 'string' ||
    record(turn.result) && record(turn.result.researchHandoff),
  );
}

function isAmbiguousFollowUp(value: string): boolean {
  const query = normalizeCompanionQuery(value).replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  return /^(?:(?:and\s+)?(?:what|how)\s+about\s+(?:that|it|this|those|them)|(?:why|how)\s+(?:is|does|do)\s+(?:that|it|this)|(?:con\s+)?(?:no|cai\s+do|dieu\s+do|phan\s+nay|vay|the)|(?:vi\s+sao|tai\s+sao)\s+(?:no|cai\s+do|dieu\s+do))$/u.test(query)
    || /^vay\s+[\p{L}\p{N} ]{1,100}\s+(?:thi\s+)?sao$/iu.test(query)
    || /^(?:(?:cho\s+)?(?:them\s+)?(?:mot\s+)?(?:vi\s+du|examples?)|(?:give|show|provide)\s+(?:me\s+)?(?:more|another|one\s+more)\s+(?:vi\s+du|examples?)|(?:more|another|additional)\s+(?:examples?|detail|details))$/iu.test(query);
}

function isExplicitResearchFollowup(value: string): boolean {
  const query = normalizeCompanionQuery(value);
  const mentionsResearch = /\b(?:research|nghien cuu|research result|ket qua nghien cuu|finding|findings|phat hien)\b/u.test(query);
  const refersBack = /\b(?:above|previous|prior|earlier|before|last|from|based on|according to|theo|tu|dua tren|trong|tren|truoc|vua roi|nay)\b/u.test(query);
  return mentionsResearch && refersBack;
}

function isEligibleTopicHistoryTurn(turn: LearningCompanionTurn): boolean {
  if (isResearchHandoffTurn(turn) || !record(turn.input) || record(turn.result) && (turn.result.lineage || turn.result.contextSnapshot || turn.result.contextSummary)
    || turn.input.kind === 'ACTION_HANDOFF' || turn.input.mode === 'PRACTICE' || turn.input.contextRefs
    || turn.input.contextSnapshot || turn.input.lineage || turn.input.imageRefs || !jsonText(turn.input)) return false;
  return record(turn.result) && turn.result.answerPurpose === 'CATALOG_LOOKUP' || Boolean(generalHistoryText(turn.result));
}

function matchesCurrentContextHistory(turn: LearningCompanionTurn, refs: CompanionContextRef[] | undefined,
  snapshots: CompanionContextSnapshot[] | undefined): boolean {
  const input = record(turn.input) ? turn.input : undefined;
  const result = record(turn.result) ? turn.result : undefined;
  const hasContext = Boolean(input?.contextRefs || input?.contextSnapshot || result?.contextSummary || result?.contextSnapshot);
  if (!hasContext) return true;
  const previousRefs = Array.isArray(input?.contextRefs) ? input.contextRefs as CompanionContextRef[] : undefined;
  const previousSnapshots = Array.isArray(input?.contextSnapshot) ? input.contextSnapshot as CompanionContextSnapshot[] : undefined;
  const refsMatch = (!previousRefs && !refs) || (Boolean(previousRefs && refs)
    && previousRefs!.length === refs!.length
    && previousRefs!.every((r, i) => contextRefKey(r) === contextRefKey(refs![i]!)));
  const snapshotsMatch = (!previousSnapshots && !snapshots) || (Boolean(previousSnapshots && snapshots)
    && previousSnapshots!.length === snapshots!.length
    && previousSnapshots!.every((s, i) => contextRefKey(s.ref) === contextRefKey(snapshots![i]!.ref)
      && s.contentHash === snapshots![i]!.contentHash && s.roadmapRevision === snapshots![i]!.roadmapRevision));
  return Boolean(result && refsMatch && snapshotsMatch);
}

function storedAnswerEnvelope(value: unknown): { answer: CompanionDraftAnswer; knowledgeBundle: CompanionKnowledgeBundle; truncated: boolean;
  readView?: CompanionReadViewV1; readState?: CompanionReadStoredState; clarification?: CompanionClarificationView } | undefined {
  if (!record(value)) return undefined;
  const answer = companionDraftAnswerSchema.safeParse(value.answer);
  const knowledgeBundle = companionKnowledgeBundleSchema.safeParse(value.knowledgeBundle);
  const clarification = companionClarificationViewSchema.safeParse(value.clarification);
  const readView = companionReadViewV1Schema.safeParse(value.readView);
  const rawState = record(value.readState) ? value.readState : undefined;
  const observations = rawState ? z.array(agentReadObservationV1Schema).max(8).safeParse(rawState.observations) : undefined;
  const searches = rawState && Array.isArray(rawState.searches) && rawState.searches.length <= 2 ? rawState.searches : undefined;
  const details = rawState && Array.isArray(rawState.details) && rawState.details.length <= 8
    && rawState.details.every((detail) => record(detail) && ['read_public_roadmap', 'read_owned_roadmap'].includes(String(detail.capability))
      && typeof detail.roadmapId === 'string' && record(detail.args)) ? rawState.details as CompanionReadDetailState[] : undefined;
  const passages = rawState ? z.array(companionKnowledgePassageSchema).max(COMPANION_BOUNDS.passages).safeParse(rawState.passages ?? []) : undefined;
  const selectedRefs = rawState ? z.array(agentRoadmapEntityRefV1Schema).max(20).safeParse(rawState.selectedRefs ?? []) : undefined;
  const requestedRefs = rawState?.requestedRefs === undefined ? undefined
    : z.array(agentRoadmapEntityRefV1Schema).max(2).refine((refs) => refs.every((ref) => ref.kind !== 'ITEM')
      && new Set(refs.map((ref) => JSON.stringify(ref))).size === refs.length).safeParse(rawState.requestedRefs);
  const rawNarrative = rawState?.modelNarrative ?? value.modelNarrative;
  const modelNarrative = rawNarrative === undefined ? undefined : companionReadModelNarrativeV1Schema.safeParse(rawNarrative);
  const citations = rawState && Array.isArray(rawState.citations) && rawState.citations.length <= 2
    ? rawState.citations.map(parsePublicCompanionCitation) : undefined;
  const publicSnapshotFingerprint = rawState && (Number.isSafeInteger(rawState.publicSnapshotFingerprint)
    && (rawState.publicSnapshotFingerprint as number) > 0 || typeof rawState.publicSnapshotFingerprint === 'string'
    && /^[a-f0-9]{64}$/iu.test(rawState.publicSnapshotFingerprint)) ? rawState.publicSnapshotFingerprint as string | number : undefined;
  const narrativeExpectedTargets = requestedRefs?.success && requestedRefs.data.length
    ? requestedRefs.data
    : selectedRefs?.success && selectedRefs.data.length ? selectedRefs.data : undefined;
  const narrativeMatchesTargets = !modelNarrative || modelNarrative.success && Boolean(narrativeExpectedTargets?.length)
    && modelNarrative.data.targetRefs.length === narrativeExpectedTargets!.length
    && modelNarrative.data.targetRefs.every((ref, index) => JSON.stringify(ref) === JSON.stringify(narrativeExpectedTargets![index]))
    && passages?.success === true && modelNarrative.data.blocks.every((block) => block.citationRefs.every((ref) => passages.data.some((passage) => passage.refId === ref)));
  const readState = observations?.success && searches && (!requestedRefs || requestedRefs.success)
    && (!modelNarrative || modelNarrative.success)
    && narrativeMatchesTargets
    ? { observations: observations.data, searches: searches as CompanionReadSearchState[],
      ...(details ? { details } : {}),
      ...(requestedRefs ? { requestedRefs: requestedRefs.data } : {}),
      ...(selectedRefs?.success && selectedRefs.data.length ? { selectedRefs: selectedRefs.data } : {}),
        ...(modelNarrative ? { modelNarrative: modelNarrative.data } : {}),
      ...(readView.success ? { readView: readView.data } : {}),
      ...(Array.isArray(rawState?.contextRefs) ? { contextRefs: rawState.contextRefs as CompanionContextRef[] } : {}),
      ...(passages?.success && passages.data.length ? { passages: passages.data } : {}),
      ...(citations?.length && citations.every((citation): citation is CompanionContextCitation => citation !== undefined)
        ? { citations: citations as CompanionContextCitation[] } : {}),
      ...(publicSnapshotFingerprint !== undefined ? { publicSnapshotFingerprint } : {}) }
    : undefined;
  return answer.success && knowledgeBundle.success
    ? { answer: answer.data, knowledgeBundle: knowledgeBundle.data, truncated: value.truncated === true,
      ...(readView.success ? { readView: readView.data } : {}), ...(readState ? { readState } : {}),
      ...(clarification.success ? { clarification: clarification.data } : {}) } : undefined;
}

function parsePublicCompanionCitation(value: unknown): CompanionContextCitation | undefined {
  if (!record(value)) return undefined;
  const ref = companionContextRefSchema.safeParse(value.ref);
  if (!ref.success || (ref.data.kind !== 'PUBLIC_ROADMAP' && ref.data.kind !== 'SKILL_ROADMAP')
    || typeof value.fingerprint !== 'string' || !/^[a-f0-9]{64}$/iu.test(value.fingerprint) || !record(value.source)) return undefined;
  const expectedKind = ref.data.kind === 'SKILL_ROADMAP' ? 'SKILL' : 'ROADMAP';
  const source = value.source;
  if (source.kind !== expectedKind || source.sourceId !== ref.data.id || typeof source.title !== 'string'
    || !source.title.trim() || source.title.length > 200 || typeof source.href !== 'string'
    || !/^\/roadmaps\/[A-Za-z0-9%._~/-]+$/u.test(source.href) || source.href.includes('..')) return undefined;
  return { ref: ref.data, fingerprint: value.fingerprint, source: { kind: expectedKind, sourceId: ref.data.id,
    title: source.title, href: source.href } };
}

function storedReadCheckpoint(value: unknown): CompanionReadStoredState | undefined {
  if (!record(value) || !record(value.readCheckpoint)) return undefined;
  const answer = storedAnswerEnvelope({ answer: { groundingStatus: 'GENERAL', blocks: [{ text: 'Checkpoint', evidence: 'GENERAL', citationRefs: [] }] },
    knowledgeBundle: { query: 'checkpoint', passages: [], relatedResources: [], retrievalReason: 'NO_MATCH' },
    readState: value.readCheckpoint, readView: value.readCheckpoint.readView });
  return answer?.readState;
}

function roadmapContextKey(ref: CompanionContextRef): string | undefined {
  return ref.kind === 'MY_ROADMAP' || ref.kind === 'PUBLIC_ROADMAP' || ref.kind === 'SKILL_ROADMAP'
    ? `${ref.kind}:${ref.id}` : undefined;
}

function exactRequestedReadEvidenceAvailable(state: CompanionReadStoredState): boolean {
  const requested = state.requestedRefs;
  if (!requested?.length || requested.length > 2 || requested.some((ref) => ref.kind === 'ITEM')) return false;
  const contextKeys = new Set((state.contextRefs ?? []).flatMap((ref) => roadmapContextKey(ref) ?? []));
  const passageKeys = new Set((state.passages ?? []).flatMap((passage) => passage.target.kind === 'CONTEXT'
    ? [roadmapContextKey(passage.target.ref) ?? ''] : []));
  const citationKeys = new Set((state.citations ?? []).flatMap((citation) => {
    const key = roadmapContextKey(citation.ref);
    return key ? [key] : [];
  }));
  return requested.every((ref) => {
    const key = `${ref.kind}:${ref.id}`;
    const capability = ref.kind === 'MY_ROADMAP' ? 'read_owned_roadmap' : 'read_public_roadmap';
    const detail = state.details?.find((candidate) => candidate.capability === capability && candidate.roadmapId === ref.id);
    const observation = detail && state.observations.some((candidate) => candidate.capability === detail.capability
      && candidate.argsHash === serviceBodyHash({ roadmapId: detail.roadmapId, ...detail.args })
      && candidate.page.status === 'OK' && candidate.page.provenance.entityRefs.some((entity) => entity.kind === ref.kind && entity.id === ref.id)
      && (ref.kind === 'MY_ROADMAP' || state.publicSnapshotFingerprint !== undefined
        && candidate.page.provenance.revisionOrFingerprint === state.publicSnapshotFingerprint
        && publicSnapshotFingerprintOf(state.observations) === state.publicSnapshotFingerprint));
    const citation = state.citations?.find((candidate) => roadmapContextKey(candidate.ref) === key);
    const passage = state.passages?.find((candidate) => candidate.target.kind === 'CONTEXT'
      && roadmapContextKey(candidate.target.ref) === key && candidate.target.fingerprint === citation?.fingerprint);
    return Boolean(observation && contextKeys.has(key) && passageKeys.has(key) && citationKeys.has(key) && passage && citation);
  }) && contextKeys.size === requested.length && requested.every((ref) => contextKeys.has(`${ref.kind}:${ref.id}`));
}

function stripInlinePassageRefIds(text: string, refIds: Iterable<string>): string {
  const validIds = [...refIds].filter((refId) => UUID_PATTERN.test(refId));
  if (!validIds.length) return text;
  const alternation = validIds.map((refId) => refId.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|');
  const groupPattern = new RegExp(
    `\\s*(?:\\[[\\s,;]*(?:${alternation})(?:[\\s,;]+(?:${alternation}))*[\\s,;]*\\]|\\([\\s,;]*(?:${alternation})(?:[\\s,;]+(?:${alternation}))*[\\s,;]*\\))`,
    'giu',
  );
  const cleaned = text.replace(groupPattern, '').trim();
  return cleaned || text;
}

function sanitizeModelNarrativePassageRefs(
  narrative: CompanionReadModelNarrativeV1,
  refIds: Iterable<string>,
): CompanionReadModelNarrativeV1 {
  const blocks = narrative.blocks.map((block) => ({
    ...block,
    text: stripInlinePassageRefIds(block.text, refIds),
  }));
  const parsed = companionReadModelNarrativeV1Schema.safeParse({ ...narrative, blocks });
  return parsed.success ? parsed.data : narrative;
}

function groundedReadNarrative(answer: Extract<CompanionReadDecisionV1, { kind: 'ANSWER' }>['answer'],
  state: CompanionReadStoredState): CompanionReadModelNarrativeV1 | undefined {
  const targets = state.requestedRefs?.length ? state.requestedRefs : state.selectedRefs;
  if (!targets?.length) return undefined;
  if (state.requestedRefs?.length && !exactRequestedReadEvidenceAvailable(state)) return undefined;
  const passages = state.passages ?? [];
  const passageTargets = new Map(passages.flatMap((passage) => passage.target.kind === 'CONTEXT'
    ? [[passage.refId, roadmapContextKey(passage.target.ref) ?? ''] as const] : []));
  const expected = new Set(targets.map((ref) => `${ref.kind}:${ref.id}`));
  const citedTargets = new Set<string>();
  for (const block of answer.blocks) for (const ref of block.citationRefs) {
    const key = passageTargets.get(ref);
    if (key) citedTargets.add(key);
  }
  if (answer.blocks.some((block) => block.evidence !== 'GROUNDED'
    || block.citationRefs.some((ref) => !expected.has(passageTargets.get(ref) ?? '')))
    || targets.some((ref) => !citedTargets.has(`${ref.kind}:${ref.id}`))) return undefined;
  const refIds = passages.map((passage) => passage.refId);
  const blocks = answer.blocks.map((block) => ({ ...block, text: stripInlinePassageRefIds(block.text, refIds) }));
  const parsed = companionReadModelNarrativeV1Schema.safeParse({ blocks, targetRefs: targets });
  return parsed.success ? parsed.data : undefined;
}

function modelNarrativeMatchesProjectedAnswer(narrative: CompanionReadModelNarrativeV1, answer: CompanionAnswer): boolean {
  if (answer.groundingStatus !== 'GROUNDED') return false;
  const sourceRefs = new Set(answer.supportingSources.flatMap((source) => source.citationRefs));
  if (narrative.blocks.some((block) => block.citationRefs.some((ref) => !sourceRefs.has(ref)))) return false;
  return narrative.targetRefs.every((ref) => {
    const sourceKind = ref.kind === 'PUBLIC_ROADMAP' ? 'ROADMAP' : ref.kind === 'SKILL_ROADMAP' ? 'SKILL'
      : ref.kind === 'MY_ROADMAP' ? 'MY_ROADMAP' : undefined;
    return Boolean(sourceKind && answer.supportingSources.some((source) => 'kind' in source && source.kind === sourceKind && source.sourceId === ref.id));
  });
}

function checkpointContainsSuccessfulRead(value: unknown): boolean {
  const checkpoint = storedReadCheckpoint(value);
  return Boolean(checkpoint?.readView && checkpoint.searches.length > 0
    && checkpoint.observations.some(({ page }) => page.status === 'OK' || page.status === 'NO_MATCH'));
}

function cachedPublicSelectionReady(state: CompanionReadStoredState): boolean {
  const selectedRefs = state.selectedRefs ?? [];
  const requestedRefs = state.requestedRefs;
  const details = state.details ?? [];
  const passages = state.passages ?? [];
  const citations = state.citations ?? [];
  if (requestedRefs?.length === 0 || requestedRefs?.length && requestedRefs.some((ref) =>
    !selectedRefs.some((selected) => JSON.stringify(selected) === JSON.stringify(ref)))) return false;
  return state.publicSnapshotFingerprint !== undefined && selectedRefs.length > 0
    && selectedRefs.every((ref) => (ref.kind === 'PUBLIC_ROADMAP' || ref.kind === 'SKILL_ROADMAP')
      && details.some((detail) => detail.capability === 'read_public_roadmap' && detail.roadmapId === ref.id
        && state.observations.some((observation) => observation.capability === detail.capability
          && observation.argsHash === serviceBodyHash({ roadmapId: detail.roadmapId, ...detail.args })
          && observation.page.status === 'OK' && observation.page.provenance.owner === 'COURSE'
          && observation.page.provenance.exportDisposition === 'GENERAL'
          && observation.page.provenance.revisionOrFingerprint === state.publicSnapshotFingerprint
          && observation.page.provenance.entityRefs.some((entity) => entity.kind === ref.kind && entity.id === ref.id)))
      && passages.some((passage) => {
        const target = passage.target;
        return target.kind === 'CONTEXT' && contextRefKey(target.ref) === contextRefKey(ref)
          && citations.some((citation) => contextRefKey(citation.ref) === contextRefKey(ref)
            && citation.fingerprint === target.fingerprint);
      }));
}

function storedComposition(value: unknown): AgentCompositionV1 | undefined {
  if (!record(value)) return undefined;
  const parsed = agentCompositionV1Schema.safeParse(value.composition);
  return parsed.success ? parsed.data : undefined;
}

function publicSnapshotFingerprintOf(observations: AgentReadObservationV1[]): string | number | undefined {
  for (const observation of [...observations].reverse()) {
    if (observation.capability !== 'search_public_roadmaps'
      || (observation.page.status !== 'OK' && observation.page.status !== 'NO_MATCH')
      || observation.page.provenance.owner !== 'COURSE' || observation.page.provenance.exportDisposition !== 'GENERAL') continue;
    const fingerprint = observation.page.provenance.revisionOrFingerprint;
    if (typeof fingerprint === 'string' || Number.isSafeInteger(fingerprint)) return fingerprint;
  }
  return undefined;
}

function hasObservedPublicPair(refs: AgentRoadmapEntityRefV1[] | undefined, observations: AgentReadObservationV1[],
  searches: CompanionReadSearchState[], readView?: CompanionReadViewV1): boolean {
  if (!refs || refs.length !== 2 || refs.some((ref) => ref.kind === 'MY_ROADMAP' || ref.kind === 'ITEM')
    || new Set(refs.map((ref) => `${ref.kind}:${ref.id}`)).size !== 2 || readView?.searchCapability !== 'search_public_roadmaps') return false;
  const searchState = [...searches].reverse().find((entry) => entry.capability === 'search_public_roadmaps');
  const search = [...observations].reverse().find((entry) => entry.capability === 'search_public_roadmaps');
  const searchPage = search?.page;
  if (!searchState || !searchPage || searchPage.status !== 'OK' || searchPage.provenance.owner !== 'COURSE'
    || searchPage.provenance.exportDisposition !== 'GENERAL'
    || searchState.queryFingerprint !== readView.queryFingerprint) return false;
  const fingerprint = searchPage.provenance.revisionOrFingerprint;
  return refs.every((ref) => {
    const candidate = readView.candidates.find((entry) => entry.id === ref.id);
    const summary = searchPage.data.find((entry) => entry.id === ref.id);
    const kind = candidate?.type === 'PUBLIC_ROADMAP' && candidate.kind === 'SKILL_BASED' ? 'SKILL_ROADMAP' : 'PUBLIC_ROADMAP';
    return Boolean(candidate?.type === 'PUBLIC_ROADMAP' && summary && kind === ref.kind
      && candidate.revisionOrFingerprint === fingerprint && summary.revisionOrFingerprint === fingerprint
      && searchPage.provenance.entityRefs.some((entry) => entry.kind === ref.kind && entry.id === ref.id));
  });
}

function publicDetailsMatchSearchFingerprint(observations: AgentReadObservationV1[], readView?: CompanionReadViewV1): boolean {
  if (readView?.searchCapability !== 'search_public_roadmaps') return true;
  const fingerprint = publicSnapshotFingerprintOf(observations);
  if (fingerprint === undefined) return false;
  return observations.every((observation) => {
    if (observation.capability !== 'read_public_roadmap' || observation.page.status !== 'OK') return true;
    if (observation.page.provenance.revisionOrFingerprint !== fingerprint || observation.page.provenance.entityRefs.length !== 1) return false;
    const [ref] = observation.page.provenance.entityRefs;
    const candidate = ref && readView.candidates.find((entry) => entry.id === ref.id);
    return Boolean(ref && candidate?.type === 'PUBLIC_ROADMAP'
      && ref.kind === (candidate.kind === 'SKILL_BASED' ? 'SKILL_ROADMAP' : 'PUBLIC_ROADMAP')
      && candidate.revisionOrFingerprint === fingerprint);
  });
}

function mergeParallelPublicSearchCalls(calls: CompanionReadCall[]): CompanionReadCall | undefined {
  if (calls.length < 2 || calls.some((call) => call.name !== 'search_public_roadmaps')) return undefined;
  const args = calls.map((call) => call.args as Record<string, unknown>);
  if (args.some((entry) => typeof entry.query !== 'string' || !entry.query.trim() || entry.cursor !== undefined)) return undefined;
  const base = args[0]!;
  if (args.some((entry) => entry.kind !== base.kind || entry.status !== base.status || entry.limit !== base.limit)) return undefined;
  const queries = args.map((entry) => String(entry.query).trim());
  const normalized = queries.map((query) => normalizeCompanionQuery(query).replace(/[^\p{L}\p{N}]+/gu, ' ').trim());
  if (normalized.some((query) => !query) || new Set(normalized).size !== normalized.length) return undefined;
  const query = queries.join(' và ');
  if (query.length > 200) return undefined;
  return { ...calls[0]!, args: { ...base, query } } as CompanionReadCall;
}

type RequestedItemPair = {
  items: Array<{ ref: AgentRoadmapEntityRefV1; itemId: string; itemTitle: string; matchedBy: 'ID' | 'TITLE' }>;
};

type RequestedItemPairResolution = { kind: 'NOT_REQUESTED' | 'UNRESOLVED' } | { kind: 'RESOLVED'; pair: RequestedItemPair };

function normalizedItemPhrase(value: string): string {
  return normalizeCompanionQuery(value).replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

function textContainsWholeItemPhrase(text: string, phrase: string): boolean {
  return Boolean(phrase) && ` ${text} `.includes(` ${phrase} `);
}

function roadmapTitlePhrases(title: string): string[] {
  const phrases = new Set([normalizedItemPhrase(title)].filter(Boolean));
  const parenthetical = /^([^(]+)\(([^)]+)\)/u.exec(title);
  if (parenthetical) for (const part of [parenthetical[1]!, parenthetical[2]!]) {
    const phrase = normalizedItemPhrase(part);
    if (phrase) phrases.add(phrase);
  }
  return [...phrases];
}

function resolveRequestedItemPair(text: string, refs: AgentRoadmapEntityRefV1[] | undefined,
  readView?: CompanionReadViewV1): RequestedItemPairResolution {
  const normalizedText = normalizedItemPhrase(text);
  const hasItemMarker = /\b(?:items?|muc\s+hoc|chu\s+de)\b/u.test(normalizedText);
  if (readView?.searchCapability === 'search_owned_roadmaps' || refs?.some((ref) => ref.kind === 'MY_ROADMAP')) {
    return { kind: 'NOT_REQUESTED' };
  }
  if (!refs || refs.length !== 2 || readView?.searchCapability !== 'search_public_roadmaps'
    || refs.some((ref) => ref.kind === 'ITEM')) {
    return hasItemMarker ? { kind: 'UNRESOLVED' } : { kind: 'NOT_REQUESTED' };
  }
  const entries = refs.map((ref) => {
    const candidate = readView.candidates.find((entry) => entry.id === ref.id && entry.type === 'PUBLIC_ROADMAP'
      && ref.kind === (entry.kind === 'SKILL_BASED' ? 'SKILL_ROADMAP' : 'PUBLIC_ROADMAP'));
    return candidate ? { ref, candidate, items: candidate.matchedItems } : undefined;
  });
  if (entries.some((entry) => !entry)) return hasItemMarker ? { kind: 'UNRESOLVED' } : { kind: 'NOT_REQUESTED' };
  const roadmapTitles = new Set(entries.flatMap((entry) => roadmapTitlePhrases(entry!.candidate.title)));
  const itemMentions = entries.flatMap((entry) => entry!.items.flatMap((item) => {
    const idPhrase = normalizedItemPhrase(item.itemRef.id);
    const titlePhrase = normalizedItemPhrase(item.title);
    const explicitId = text.toLowerCase().split(/[^a-z0-9._-]+/u).includes(item.itemRef.id.toLowerCase());
    return [{ item, ref: entry!.ref,
      idHit: !roadmapTitles.has(idPhrase) && (hasItemMarker && textContainsWholeItemPhrase(normalizedText, idPhrase) || explicitId),
      titleHit: textContainsWholeItemPhrase(normalizedText, titlePhrase), idPhrase, titlePhrase }];
  }));
  if (!hasItemMarker && !itemMentions.some((entry) => entry.idHit)) return { kind: 'NOT_REQUESTED' };

  const selected: RequestedItemPair['items'] = [];
  for (const entry of entries) {
    const roadmapItems = itemMentions.filter((candidate) => candidate.ref.id === entry!.ref.id);
    const idMatches = roadmapItems.filter((candidate) => candidate.idHit);
    if (idMatches.length > 1) return { kind: 'UNRESOLVED' };
    if (idMatches.length === 1) {
      const match = idMatches[0]!;
      selected.push({ ref: match.ref, itemId: match.item.itemRef.id,
        itemTitle: match.item.title, matchedBy: 'ID' });
      continue;
    }
    const titleMatches = roadmapItems.filter((candidate) => candidate.titleHit
      && !roadmapItems.some((other) => other.item.itemRef.id !== candidate.item.itemRef.id && other.titleHit
        && other.titlePhrase.length > candidate.titlePhrase.length
        && ` ${other.titlePhrase} `.includes(` ${candidate.titlePhrase} `)));
    if (titleMatches.length !== 1) return { kind: 'UNRESOLVED' };
    const match = titleMatches[0]!;
    selected.push({ ref: match.ref, itemId: match.item.itemRef.id,
      itemTitle: match.item.title, matchedBy: 'TITLE' });
  }
  if (selected.length !== 2 || selected[0]!.itemId === selected[1]!.itemId
    || selected[0]!.matchedBy === 'TITLE' && selected[1]!.matchedBy === 'TITLE'
      && normalizedItemPhrase(selected[0]!.itemTitle) === normalizedItemPhrase(selected[1]!.itemTitle)) return { kind: 'UNRESOLVED' };
  return { kind: 'RESOLVED', pair: { items: selected } };
}

function compositionProgress(composition: AgentCompositionV1) {
  return companionCompositionProgressV1Schema.parse({ version: composition.version, id: composition.id,
    revision: composition.revision, status: composition.status, origin: composition.origin,
    ...(composition.displayedSetFingerprint ? { displayedSetFingerprint: composition.displayedSetFingerprint } : {}),
    ...(composition.selection ? { selection: composition.selection } : {}),
    steps: composition.steps.map(({ id, kind, state, dependsOn }) => ({ id, kind, state, ...(dependsOn ? { dependsOn } : {}) })) });
}

function compositionAfterOperatorChild(composition: AgentCompositionV1, task: Record<string, unknown>, operation?: Record<string, unknown>, actorId?: string) {
  const outcome = record(task.outcome) ? task.outcome : {};
  const verified = task.status === 'COMPLETED'
    && ['COMPLETE', 'APPLIED_THEN_CHANGED', 'APPLIED_THEN_LEARNING_CHANGED'].includes(String(outcome.kind ?? ''))
    && operatorOperationProofMatches({ ownerId: actorId, taskId: task.id, operation, outcome });
  const uncertain = operation?.status === 'UNKNOWN' || operation?.status === 'APPLYING'
    || outcome.reason === 'UNKNOWN_OUTCOME' || task.status === 'PARTIAL' && operation?.status === 'COMMITTED' && !verified;
  let status: AgentCompositionV1['status'];
  let prepare: AgentCompositionV1['steps'][number]['state'];
  let confirm: AgentCompositionV1['steps'][number]['state'];
  let verify: AgentCompositionV1['steps'][number]['state'];
  let report: AgentCompositionV1['steps'][number]['state'];
  if (verified) [status, prepare, confirm, verify, report] = ['COMPLETED', 'COMPLETED', 'COMPLETED', 'COMPLETED', 'COMPLETED'];
  else if (uncertain) [status, prepare, confirm, verify, report] = ['UNKNOWN', 'COMPLETED', 'COMPLETED', 'UNKNOWN', 'WAITING_INPUT'];
  else if (task.status === 'WAITING_CONFIRMATION') [status, prepare, confirm, verify, report] = ['WAITING_CONFIRMATION', 'COMPLETED', 'WAITING_CONFIRMATION', 'QUEUED', 'QUEUED'];
  else if (task.status === 'APPLY_QUEUED' || task.status === 'VERIFYING') [status, prepare, confirm, verify, report] = ['EXECUTING', 'COMPLETED', 'COMPLETED', 'RUNNING', 'QUEUED'];
  else if (task.status === 'WAITING_INPUT') [status, prepare, confirm, verify, report] = ['WAITING_INPUT', 'RUNNING', 'WAITING_INPUT', 'QUEUED', 'QUEUED'];
  else if (task.status === 'CANCELLED' && operation?.status !== 'COMMITTED') [status, prepare, confirm, verify, report] = ['CANCELLED', 'COMPLETED', 'CANCELLED', 'QUEUED', 'QUEUED'];
  else if (task.status === 'FAILED' || task.status === 'EXPIRED' || task.status === 'PARTIAL') [status, prepare, confirm, verify, report] = ['PARTIAL', 'COMPLETED', 'COMPLETED', 'PARTIAL', 'WAITING_INPUT'];
  else [status, prepare, confirm, verify, report] = ['RUNNING', 'RUNNING', 'QUEUED', 'QUEUED', 'QUEUED'];
  return agentCompositionV1Schema.parse({ ...composition, status,
    steps: composition.steps.map((step) => step.id === 'prepare' ? { ...step, state: prepare }
      : step.id === 'confirm' ? { ...step, state: confirm }
        : step.id === 'verify' ? { ...step, state: verify }
          : step.id === 'report' ? { ...step, state: report } : step) });
}

function compositionAfterCloneProposal(composition: AgentCompositionV1, raw: unknown) {
  const parsed = personalRoadmapCloneProposalViewSchema.safeParse(raw);
  if (!parsed.success || parsed.data.originatingTurnId !== composition.id
    || parsed.data.sourceRoadmapId !== composition.selection?.ref.id
    || parsed.data.sourceFingerprint !== composition.selection?.sourceFingerprint) return composition;
  const proposal = parsed.data;
  let status: AgentCompositionV1['status'];
  let confirm: AgentCompositionV1['steps'][number]['state'];
  let verify: AgentCompositionV1['steps'][number]['state'];
  let report: AgentCompositionV1['steps'][number]['state'];
  if (proposal.status === 'READY') [status, confirm, verify, report] = ['WAITING_CONFIRMATION', 'WAITING_CONFIRMATION', 'QUEUED', 'QUEUED'];
  else if (proposal.status === 'CANCELLED') [status, confirm, verify, report] = ['CANCELLED', 'CANCELLED', 'QUEUED', 'QUEUED'];
  else if (proposal.status === 'EXPIRED') [status, confirm, verify, report] = ['EXPIRED', 'EXPIRED', 'QUEUED', 'QUEUED'];
  else if (proposal.receipt.status === 'UNKNOWN') [status, confirm, verify, report] = ['UNKNOWN', 'COMPLETED', 'UNKNOWN', 'WAITING_INPUT'];
  else if (proposal.readback?.kind === 'COMPLETE') [status, confirm, verify, report] = ['COMPLETED', 'COMPLETED', 'COMPLETED', 'COMPLETED'];
  else if (proposal.readback?.kind === 'APPLIED_THEN_CHANGED') [status, confirm, verify, report] = ['PARTIAL', 'COMPLETED', 'PARTIAL', 'WAITING_INPUT'];
  else [status, confirm, verify, report] = ['UNKNOWN', 'COMPLETED', 'UNKNOWN', 'WAITING_INPUT'];
  const steps = composition.steps.map((step) => step.id === 'prepare' ? { ...step, state: 'COMPLETED' as const }
    : step.id === 'confirm' ? { ...step, state: confirm }
      : step.id === 'verify' ? { ...step, state: verify }
        : step.id === 'report' ? { ...step, state: report } : step);
  if (composition.status === status && serviceBodyHash(composition.steps) === serviceBodyHash(steps)) return composition;
  return agentCompositionV1Schema.parse({ ...composition, revision: composition.revision + 1, status,
    steps });
}

function isCloneActionResult(value: unknown): boolean {
  if (!record(value)) return false;
  if (storedComposition(value)?.selection?.operation === 'CLONE') return true;
  const pending = companionPendingIntentSchema.safeParse(value.pendingIntent);
  if (pending.success && pending.data.operation === 'CLONE') return true;
  const stored = storedAnswerEnvelope(value);
  const decision = stored && companionActionDecisionSchema.safeParse(stored.answer.actionDecision);
  return Boolean(decision?.success && normalizeActionDecision(decision.data).kind === 'PREPARE_CLONE');
}

function parseBudgetJournal(value: unknown): CompanionBudgetJournal | undefined {
  if (!record(value) || typeof value.requestId !== 'string' || !UUID_PATTERN.test(value.requestId)
    || typeof value.phase !== 'string' || !['SENT', 'NOT_SENT', 'UNKNOWN'].includes(value.phase)
    || value.correlationId !== undefined && (typeof value.correlationId !== 'string'
      || !SAFE_TRACE_ID_PATTERN.test(value.correlationId) || value.correlationId === 'unknown')) return undefined;
  if (value.version === 3) {
    const fallback = inferenceFallbackV1Schema.safeParse(value.inferenceFallback);
    const readRequestsValid = (candidate: unknown, activePhase: unknown, limit: number) => {
      if (!Array.isArray(candidate) || candidate.length < 1 || candidate.length > limit
        || !['DECIDE', 'INITIAL_ADVANCED', 'REFINE', 'SYNTHESIZE'].includes(String(activePhase))) return false;
      const phases = new Set<string>();
      for (const request of candidate) {
        if (!record(request) || !['DECIDE', 'INITIAL_ADVANCED', 'REFINE', 'SYNTHESIZE'].includes(String(request.phase))
          || phases.has(String(request.phase)) || typeof request.requestId !== 'string' || !UUID_PATTERN.test(request.requestId)
          || typeof request.inputHash !== 'string' || !/^[a-f0-9]{64}$/u.test(request.inputHash)
          || !['SENT', 'NOT_SENT', 'UNKNOWN'].includes(String(request.dispatchCertainty))
          || !Array.isArray(request.attemptIds) || request.attemptIds.length > 8
          || !request.attemptIds.every((id) => typeof id === 'string' && UUID_PATTERN.test(id))
          || !/^(?:0|[1-9]\d*)$/u.test(String(request.reservedUsdMicros)) || !/^(?:0|[1-9]\d*)$/u.test(String(request.actualUsdMicros))
          || !Number.isSafeInteger(request.inputTokens) || Number(request.inputTokens) < 0
          || !Number.isSafeInteger(request.outputTokens) || Number(request.outputTokens) < 0) return false;
        phases.add(String(request.phase));
      }
      return phases.has(String(activePhase));
    };
    const totalsValid = (candidate: unknown) => record(candidate) && Array.isArray(candidate.attemptIds)
      && candidate.attemptIds.length <= 24 && candidate.attemptIds.every((id) => typeof id === 'string' && UUID_PATTERN.test(id))
      && /^(?:0|[1-9]\d*)$/u.test(String(candidate.reservedUsdMicros))
      && /^(?:0|[1-9]\d*)$/u.test(String(candidate.actualUsdMicros))
      && Number.isSafeInteger(candidate.inputTokens) && Number(candidate.inputTokens) >= 0
      && Number.isSafeInteger(candidate.outputTokens) && Number(candidate.outputTokens) >= 0;
    if (!fallback.success || !readRequestsValid(value.requests, value.sourceActivePhase, 3)
      || !readRequestsValid(value.backupRequests, value.activePhase, 3)
      || !totalsValid(value.sourceTotals) || !totalsValid(value.backupTotals) || !totalsValid(value.totals)) return undefined;
    const sourceIds = (value.requests as any[]).map((request) => request.requestId);
    const backupIds = (value.backupRequests as any[]).map((request) => request.requestId);
    if (serviceBodyHash([...sourceIds].sort()) !== serviceBodyHash([...fallback.data.sourceRequestIds].sort())
      || serviceBodyHash([...backupIds].sort()) !== serviceBodyHash([...fallback.data.backupRequestIds].sort())
      || !sourceIds.includes(fallback.data.sourceRequestId) || fallback.data.activeRequestId !== value.requestId
      || !backupIds.includes(fallback.data.backupRootRequestId) || !backupIds.includes(fallback.data.activeRequestId)) return undefined;
    const sourceTotals = readJournalTotals(value.requests as CompanionReadJournalRequest[]);
    const backupTotals = readJournalTotals(value.backupRequests as CompanionReadJournalRequest[]);
    const totals = readJournalTotals([...(value.requests as CompanionReadJournalRequest[]),
      ...(value.backupRequests as CompanionReadJournalRequest[])]);
    if (serviceBodyHash(sourceTotals) !== serviceBodyHash(value.sourceTotals)
      || serviceBodyHash(backupTotals) !== serviceBodyHash(value.backupTotals)
      || serviceBodyHash(totals) !== serviceBodyHash(value.totals)) return undefined;
    return value as unknown as CompanionBudgetJournalV3;
  }
  if (value.version === 2) {
    if (!['DECIDE', 'INITIAL_ADVANCED', 'REFINE', 'SYNTHESIZE'].includes(String(value.activePhase)) || !Array.isArray(value.requests)
      || value.requests.length < 1 || value.requests.length > 3 || !record(value.totals)) return undefined;
    const phases = new Set<string>();
    for (const request of value.requests) {
      if (!record(request) || !['DECIDE', 'INITIAL_ADVANCED', 'REFINE', 'SYNTHESIZE'].includes(String(request.phase))
        || phases.has(String(request.phase)) || typeof request.requestId !== 'string' || !UUID_PATTERN.test(request.requestId)
        || typeof request.inputHash !== 'string' || !/^[a-f0-9]{64}$/u.test(request.inputHash)
        || !['SENT', 'NOT_SENT', 'UNKNOWN'].includes(String(request.dispatchCertainty))
        || !Array.isArray(request.attemptIds) || request.attemptIds.length > 8
        || !request.attemptIds.every((id) => typeof id === 'string' && UUID_PATTERN.test(id))
        || !/^(?:0|[1-9]\d*)$/u.test(String(request.reservedUsdMicros)) || !/^(?:0|[1-9]\d*)$/u.test(String(request.actualUsdMicros))
        || !Number.isSafeInteger(request.inputTokens) || Number(request.inputTokens) < 0
        || !Number.isSafeInteger(request.outputTokens) || Number(request.outputTokens) < 0) return undefined;
      phases.add(String(request.phase));
    }
    if (!phases.has(String(value.activePhase)) || !Array.isArray(value.totals.attemptIds)
      || value.totals.attemptIds.length > 24 || !value.totals.attemptIds.every((id) => typeof id === 'string' && UUID_PATTERN.test(id))
      || !/^(?:0|[1-9]\d*)$/u.test(String(value.totals.reservedUsdMicros)) || !/^(?:0|[1-9]\d*)$/u.test(String(value.totals.actualUsdMicros))
      || !Number.isSafeInteger(value.totals.inputTokens) || Number(value.totals.inputTokens) < 0
      || !Number.isSafeInteger(value.totals.outputTokens) || Number(value.totals.outputTokens) < 0) return undefined;
    return value as unknown as CompanionBudgetJournalV2;
  }
  if (value.version !== undefined) return undefined;
  return value as CompanionBudgetJournal;
}

function isCompanionBudgetJournalV2(value: CompanionBudgetJournal | undefined): value is CompanionBudgetJournalV2 {
  return Boolean(value && 'version' in value && value.version === 2);
}

function isCompanionFallbackJournalV3(value: CompanionBudgetJournal | undefined): value is CompanionBudgetJournalV3 {
  return Boolean(value && 'version' in value && value.version === 3);
}

function journalDispatchState(journal: CompanionBudgetJournal | undefined): CompanionDispatchState {
  if (!journal || !('version' in journal)) return journal?.phase ?? 'NOT_SENT';
  const requests = journal.version === 3 ? [...journal.requests, ...journal.backupRequests] : journal.requests;
  return requestsDispatchState(requests);
}

function requestsDispatchState(requests: CompanionReadJournalRequest[]): CompanionDispatchState {
  if (requests.some((request) => request.dispatchCertainty === 'UNKNOWN')) return 'UNKNOWN';
  return requests.some((request) => request.dispatchCertainty === 'SENT') ? 'SENT' : 'NOT_SENT';
}

function journalRequest(journal: CompanionBudgetJournal | undefined, phase?: CompanionReadPhase): CompanionReadJournalRequest | undefined {
  if (!journal || !('version' in journal)) return undefined;
  const requests = journal.version === 3 ? journal.backupRequests : journal.requests;
  return requests.find((request) => request.phase === (phase ?? journal.activePhase));
}

function isStructuredNotFound(error: unknown): boolean {
  return error instanceof AiCapabilityError && error.code === 'NOT_FOUND';
}

function withJournalDispatchState(journal: CompanionBudgetJournal, state: CompanionDispatchState): CompanionBudgetJournal {
  if (!('version' in journal)) return { ...journal, phase: state };
  if (journal.version === 3) {
    const backupRequests = journal.backupRequests.map((request) => request.requestId === journal.inferenceFallback.activeRequestId
      ? { ...request, dispatchCertainty: state } : request);
    return { ...journal, phase: journalDispatchState({ ...journal, backupRequests }), backupRequests,
      backupTotals: readJournalTotals(backupRequests), totals: readJournalTotals([...journal.requests, ...backupRequests]) };
  }
  const active = journalRequest(journal)!;
  const requests = journal.requests.map((request) => request === active ? { ...request, dispatchCertainty: state } : request);
  return { ...journal, phase: journalDispatchState({ ...journal, requests }), requests,
    totals: readJournalTotals(requests) };
}

function readJournalTotals(requests: CompanionReadJournalRequest[]) {
  return {
    attemptIds: [...new Set(requests.flatMap((request) => request.attemptIds))].slice(0, 24),
    reservedUsdMicros: requests.reduce((sum, request) => sum + BigInt(request.reservedUsdMicros), 0n).toString(),
    actualUsdMicros: requests.reduce((sum, request) => sum + BigInt(request.actualUsdMicros), 0n).toString(),
    inputTokens: requests.reduce((sum, request) => sum + request.inputTokens, 0),
    outputTokens: requests.reduce((sum, request) => sum + request.outputTokens, 0),
  };
}

function providerUsage(value: unknown): OperatorUsage | undefined {
  if (!record(value) || !Number.isSafeInteger(value.inputTokens) || Number(value.inputTokens) < 0
    || Number(value.inputTokens) > COMPANION_BOUNDS.inputTokens
    || !Number.isSafeInteger(value.outputTokens) || Number(value.outputTokens) < 0
    || Number(value.outputTokens) > COMPANION_BOUNDS.answerTokens) return undefined;
  return { inputTokens: Number(value.inputTokens), outputTokens: Number(value.outputTokens) };
}

function providerFailure(error: unknown): { definitelyNotSent: boolean; definitivelySent: boolean; usage?: OperatorUsage } {
  if (!record(error)) return { definitelyNotSent: false, definitivelySent: false };
  return {
    definitelyNotSent: error.notDispatched === true || error.dispatchCertainty === 'NOT_SENT',
    definitivelySent: error.dispatchCertainty === 'SENT',
    usage: providerUsage(error.usage),
  };
}

function safeProviderFailureReason(error: unknown): string {
  if (!record(error)) return 'UNAVAILABLE';
  if (error.httpStatus === 429) return 'PROVIDER_QUOTA_EXCEEDED';
  return ['LOCAL_QUOTA_DENIED', 'INPUT_TOO_LARGE', 'PROVIDER_TIMEOUT'].includes(String(error.code))
    ? String(error.code) : 'UNAVAILABLE';
}

function hasGroundedContent(answer: CompanionDraftAnswer): boolean {
  return answer.groundingStatus === 'GROUNDED'
    || answer.blocks.some((block) => block.evidence === 'GROUNDED' || block.citationRefs.length > 0);
}

function parseTurnStatus(value: unknown): CompanionTurnView['status'] {
  const parsed = companionTurnStatusSchema.safeParse(value);
  if (!parsed.success) throw operatorError('INTEGRITY_FAILURE', 500);
  return parsed.data;
}

function assertCompanionLease(turn: LearningCompanionTurn, lease: CompanionLease, now = new Date()) {
  if (turn.status !== 'RUNNING' || turn.ownerId !== lease.ownerId || turn.id !== lease.turnId
    || turn.conversationId !== lease.conversationId || turn.writerGeneration !== lease.writerGeneration
    || turn.leaseToken !== lease.leaseToken || turn.workerSlot !== lease.workerSlot
    || !turn.leaseUntil || turn.leaseUntil <= now || turn.payloadExpiresAt <= now) throw operatorError('STALE_TASK');
}

function timeoutSignal(parent: AbortSignal, timeoutMs: number): { signal: AbortSignal; close(): void } {
  const controller = new AbortController();
  const onAbort = () => controller.abort(parent.reason ?? new Error('Aborted'));
  if (parent.aborted) onAbort();
  else parent.addEventListener('abort', onAbort, { once: true });
  const timer = setTimeout(() => controller.abort(new Error('TIMEOUT')), timeoutMs);
  return { signal: controller.signal, close: () => { clearTimeout(timer); parent.removeEventListener('abort', onAbort); } };
}

export class CompanionService implements OnModuleInit, OnModuleDestroy {
  private timer?: ReturnType<typeof setInterval>;
  private startupCleanupTimer?: ReturnType<typeof setTimeout>;
  private cleanupTimer?: ReturnType<typeof setInterval>;
  private ticking = false;
  private stopping = false;
  private currentTick?: Promise<void>;
  private readonly aborts = new Map<string, AbortController>();
  private readonly jobEnqueuedListeners = new Set<() => void>();

  private readonly catalog: (signal?: AbortSignal) => Promise<RoadmapCatalogSnapshot>;
  private readonly publicPageReader: (query: AgentPublicRoadmapReadArgsV1, signal?: AbortSignal) => Promise<unknown>;
  private readonly publicDetailReader: (roadmapId: string, query: AgentRoadmapDetailArgsV1, signal?: AbortSignal) => Promise<unknown>;

  constructor(readonly prisma: PrismaService, public config: CompanionRuntimeConfig,
    readonly provider: CompanionAnswerGenerator, readonly grounding: CompanionKnowledgeSource,
    readonly assertActive: (actor: TaskActor) => Promise<void> = async () => {},
    readonly operatorTasks?: OperatorTaskService, readonly contexts?: RemoteCompanionContextResolver,
    catalog: (signal?: AbortSignal) => Promise<RoadmapCatalogSnapshot> = getPublicRoadmapCatalog,
    readonly attachments = new CompanionAttachmentClient(),
    publicPageReader: (query: AgentPublicRoadmapReadArgsV1, signal?: AbortSignal) => Promise<unknown> = getPublicRoadmapPage,
    publicDetailReader: (roadmapId: string, query: AgentRoadmapDetailArgsV1, signal?: AbortSignal) => Promise<unknown> = getPublicRoadmapDetailPage,
    readonly qualificationBudget?: QualificationCallBudget,
    private readonly optimizer: AiRequestOptimizerService = new AiRequestOptimizerService(),
    private readonly currentRuntimeProfile?: (actor?: TaskActor) => Promise<{ enabled: boolean; profileVersion: string | null; termsVersion: string | null }>,
    private readonly researchDelegations?: ResearchDelegationService,
    private readonly researchTasks?: ResearchTaskService,
    private readonly unified?: UnifiedCompanionService,
    private readonly study?: StudySessionService) {
    this.catalog = catalog;
    this.publicPageReader = publicPageReader;
    this.publicDetailReader = publicDetailReader;
  }

  onJobEnqueued(listener: () => void): () => void {
    this.jobEnqueuedListeners.add(listener);
    return () => { this.jobEnqueuedListeners.delete(listener); };
  }

  private emitJobEnqueued(): void {
    for (const listener of this.jobEnqueuedListeners) {
      try { listener(); } catch { /* Wakeup listeners must not break turn admission. */ }
    }
  }

  notifyJobEnqueued(): void {
    this.emitJobEnqueued();
  }

  private async currentContextCitations(actor: TaskActor, refs: CompanionContextRef[], bundle: CompanionKnowledgeBundle,
    signal: AbortSignal, baseline?: CompanionContextResolution, allowArchived = false, includeAllRefs = false): Promise<CompanionContextCitation[]> {
    const targets = bundle.passages.flatMap((passage) => passage.target.kind === 'CONTEXT' ? [passage.target] : []);
    if (!targets.length && !refs.length) return [];
    if (!this.contexts) throw operatorError('SOURCE_UNAVAILABLE', 503);
    const resolution = await this.contexts.resolveCompanionContexts(actor, refs, signal);
    if (resolution.rejected.length || resolution.contexts.length !== refs.length) throw operatorError('SOURCE_UNAVAILABLE', 503);
    if (baseline && JSON.stringify(resolution.contexts) !== JSON.stringify(baseline.contexts)) throw operatorError('SOURCE_UNAVAILABLE', 503);
    const citedRefs = new Set(targets.map((target) => contextRefKey(target.ref)));
    const citedContexts = includeAllRefs ? resolution.contexts
      : resolution.contexts.filter((context) => citedRefs.has(contextRefKey(context.ref)));
    if ((!includeAllRefs && citedContexts.length !== citedRefs.size) || citedContexts.some((context) => context.providerDisposition !== 'ELIGIBLE')) {
      throw operatorError('SOURCE_UNAVAILABLE', 503);
    }
    const needsCatalog = citedContexts.some((context) => ['PUBLIC_ROADMAP', 'SKILL_ROADMAP', 'ITEM'].includes(context.ref.kind));
    const snapshot = needsCatalog ? await this.catalog(signal) : undefined;
    const citations: CompanionContextCitation[] = [];
    for (const context of citedContexts) {
      const ref = context.ref;
      let sourceSnapshot: unknown;
      let source: CompanionContextCitation['source'];
      if (ref.kind === 'PUBLIC_ROADMAP' || ref.kind === 'SKILL_ROADMAP') {
        const roadmap = snapshot?.dataset.roadmaps.find((candidate) => candidate.id === ref.id
          && candidate.kind === (ref.kind === 'PUBLIC_ROADMAP' ? 'ROLE_BASED' : 'SKILL_BASED')
          && (candidate.status === 'PREVIEW' || candidate.status === 'SUPPORTED'));
        if (!roadmap) throw operatorError('SOURCE_UNAVAILABLE', 503);
        const items = roadmap.placements.map((placement) => snapshot?.dataset.items.find((item) => item.id === placement.itemId) ?? null);
        if (items.some((item) => item === null)) throw operatorError('SOURCE_UNAVAILABLE', 503);
        sourceSnapshot = { roadmap, items };
        source = { kind: ref.kind === 'PUBLIC_ROADMAP' ? 'ROADMAP' : 'SKILL', sourceId: roadmap.id,
          title: roadmap.title, href: `/roadmaps/${encodeURIComponent(roadmap.slug)}` };
      } else if (ref.kind === 'ITEM') {
        const item = snapshot?.dataset.items.find((candidate) => candidate.id === ref.id);
        const slug = snapshot?.dataset.roadmaps.find((roadmap) => (roadmap.status === 'PREVIEW' || roadmap.status === 'SUPPORTED')
          && roadmap.placements.some((placement) => placement.itemId === ref.id))?.slug;
        if (!item || !slug) throw operatorError('SOURCE_UNAVAILABLE', 503);
        sourceSnapshot = item;
        source = { kind: 'ITEM', sourceId: item.id, title: item.title,
          href: `/roadmaps/${encodeURIComponent(slug)}/items/${encodeURIComponent(item.id)}` };
      } else if (ref.kind === 'MY_ROADMAP') {
        const detail = await this.contexts.getUserRoadmapDetail(actor, ref.id, signal) as {
          id: string; title: string; status: 'ACTIVE' | 'ARCHIVED'; revision: number;
          groups: Array<{ title: string; order: number }>;
          items: Array<{ itemId: string; title: string; summary: string; groupTitle: string; order: number;
            prerequisites: Array<{ itemId: string; title: string }> }>;
        };
        if (detail.id !== ref.id || (!allowArchived && detail.status !== 'ACTIVE') || detail.title !== context.title
          || detail.revision !== context.freshness.roadmapRevision) throw operatorError('SOURCE_UNAVAILABLE', 503);
        sourceSnapshot = detail;
        source = { kind: 'MY_ROADMAP', sourceId: detail.id, title: detail.title, href: `/my-roadmaps/${encodeURIComponent(detail.id)}` };
      } else if (ref.kind === 'LESSON') {
        sourceSnapshot = { title: context.title, scope: context.scope, freshness: context.freshness };
        source = { kind: 'LESSON', sourceId: `lesson:${ref.courseId}:${ref.lessonId}`, title: context.title,
          href: `/learn/${encodeURIComponent(ref.courseId)}/lesson/${encodeURIComponent(ref.lessonId)}` };
      } else {
        throw operatorError('SOURCE_UNAVAILABLE', 503);
      }
      const fingerprint = personalFingerprint({ ref, freshness: context.freshness,
        sourceSnapshotHash: personalFingerprint(sourceSnapshot) });
      if (targets.some((target) => contextRefKey(target.ref) === contextRefKey(ref) && target.fingerprint !== fingerprint)) {
        throw operatorError('SOURCE_UNAVAILABLE', 503);
      }
      citations.push({ ref, fingerprint, source });
    }
    return citations;
  }

  private async appendActionOptions(actor: TaskActor, query: string, signal: AbortSignal, contextRefs?: CompanionContextRef[]): Promise<CompanionActionOptions> {
    if (!this.contexts) throw operatorError('SOURCE_UNAVAILABLE', 503);
    const [ownerResultRaw, catalog] = await Promise.all([
      this.contexts.queryUserRoadmaps(actor, signal), this.catalog(signal),
    ]);
    const ownerResult = z.object({ roadmaps: z.array(z.object({ id: z.string().uuid(), title: z.string().min(1).max(200),
      status: z.enum(['ACTIVE', 'ARCHIVED']), revision: z.number().int().positive(), itemCount: z.number().int().min(0),
      updatedAt: z.string().datetime({ offset: true }) }).strict()).max(50) }).strict().parse(ownerResultRaw);
    const ownedRoadmaps = ownerResult.roadmaps.filter((roadmap) => roadmap.status === 'ACTIVE');
    const normalizedQuery = normalizeCompanionQuery(query);

    const selectedContextOwned = contextRefs?.find((r) => r.kind === 'MY_ROADMAP');
    const ownedFromContext = selectedContextOwned
      ? ownedRoadmaps.find((r) => r.id === selectedContextOwned.id)
      : undefined;

    const stopWords = new Set(['add', 'append', 'to', 'my', 'personal', 'roadmap', 'roadmaps', 'them', 'bo', 'sung', 'vao', 'cua', 'toi', 'lo', 'trinh', 'nay', 'this', 'it']);
    const queryWords = new Set(normalizedQuery.split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 1 && !stopWords.has(w)));
    const matchingOwned = ownedRoadmaps.filter((roadmap) => {
      const titleNorm = normalizeCompanionQuery(roadmap.title);
      if (normalizedQuery.includes(titleNorm)) return true;
      const titleWords = titleNorm.split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 1 && !stopWords.has(w));
      return titleWords.some((w) => queryWords.has(w));
    });
    const selectedOwned = ownedFromContext ?? (matchingOwned.length === 1 ? matchingOwned[0] : matchingOwned.length === 0 && ownedRoadmaps.length === 1 ? ownedRoadmaps[0] : undefined);

    const ownedTitleTerms = new Set(selectedOwned ? normalizeCompanionQuery(selectedOwned.title).split(/[^\p{L}\p{N}]+/u) : []);
    const queryTerms = new Set(normalizedQuery.split(/[^\p{L}\p{N}]+/u)
      .filter((term) => term.length > 1 && !stopWords.has(term) && !ownedTitleTerms.has(term)));
    const candidates = catalog.dataset.roadmaps.filter((roadmap) => roadmap.kind === 'SKILL_BASED'
      && (roadmap.status === 'PREVIEW' || roadmap.status === 'SUPPORTED'))
      .map((roadmap) => ({ roadmap, score: normalizeCompanionQuery(roadmap.title)
        .split(/[^\p{L}\p{N}]+/u).filter((term) => queryTerms.has(term)).length }))
      .filter((candidate) => candidate.score > 0).sort((left, right) => right.score - left.score || left.roadmap.id.localeCompare(right.roadmap.id));
    const selectedSkill = candidates.length > 0 && (candidates.length === 1 || candidates[0]!.score > candidates[1]!.score)
      ? candidates[0]!.roadmap : undefined;

    const selectedContextPublic = contextRefs?.find((r) => r.kind === 'PUBLIC_ROADMAP' || r.kind === 'SKILL_ROADMAP');
    const publicCandidates = catalog.dataset.roadmaps.filter((roadmap) =>
      (roadmap.status === 'PREVIEW' || roadmap.status === 'SUPPORTED')
      && ((selectedContextPublic && roadmap.id === selectedContextPublic.id)
        || (roadmap.kind === 'ROLE_BASED' && normalizedQuery.includes(normalizeCompanionQuery(roadmap.title)))));
    const publicRoadmaps = publicCandidates.map((r) => ({
      roadmapId: r.id,
      title: r.title,
      status: r.status as 'PREVIEW' | 'SUPPORTED',
    }));

    return companionActionOptionsSchema.parse({
      ownedRoadmaps: selectedOwned
        ? [{ roadmapId: selectedOwned.id, title: selectedOwned.title, status: selectedOwned.status, revision: selectedOwned.revision }]
        : (matchingOwned.length > 1 ? matchingOwned.map((r) => ({ roadmapId: r.id, title: r.title, status: r.status, revision: r.revision })) : []),
      publicSkills: selectedSkill ? [{ skillRoadmapId: selectedSkill.id, title: selectedSkill.title, status: selectedSkill.status as 'PREVIEW' | 'SUPPORTED' }] : [],
      ...(publicRoadmaps.length > 0 ? { publicRoadmaps } : {}),
    });
  }

  private resolveCompanionIntent(input: {
    text: string;
    actor: TaskActor;
    contextRefs?: CompanionContextRef[];
    actionOptions?: CompanionActionOptions;
    activePendingIntent?: CompanionPendingIntent;
    turnId: string;
    activeContextTitle?: string;
  }): { decision: CompanionActionDecision; answerText: string; pendingIntent?: CompanionPendingIntent; answerPurpose?: CompanionTurnView['answerPurpose'] } | undefined {
    const text = input.text;
    const actionOptions = input.actionOptions;
    const activePendingIntent = input.activePendingIntent;

    if (isUnsupportedCandidate(text)) {
      const isRemove = /\b(?:xoa|delete|remove|huy\s+bo|loai\s+bo)\b/ui.test(text);
      const attemptedOperation = isRemove ? 'REMOVE' : 'UPDATE';
      const opName = isRemove ? 'xóa' : 'đổi tên hoặc chỉnh sửa';
      const message = `Hiện tại trợ lý AI chưa hỗ trợ thao tác ${opName} lộ trình hoặc môn học. Bạn vui lòng thực hiện trực tiếp trên trang quản lý My Roadmap nhé.`;
      return {
        decision: { kind: 'UNSUPPORTED', attemptedOperation, message },
        answerText: message,
      };
    }

    const newActionRequest = isAppendRequestCandidate(text) || isCloneRequestCandidate(text)
      || isAmbiguousActionRequest(text) || isCreateRoadmapRequestCandidate(text);
    if (newActionRequest || activePendingIntent && isAssentQuery(text)) {
      return { decision: { kind: 'CHAT' }, answerText:
        'Trong phiên bản hiện tại, Trợ lý học tập hỗ trợ hỏi đáp và tra cứu Skill công khai. Để lập hoặc chỉnh sửa My Roadmap, bạn hãy dùng lệnh /create-roadmap hoặc nút Tạo lộ trình ngay trong khung chat.' };
    }

    if (isDissentQuery(text)) {
      const isReadRequest = isReadMyRoadmapsRequest(text);
      if (isReadRequest) {
        return undefined;
      }
      const message = 'Đã hủy yêu cầu trước đó. Bạn muốn tìm hiểu hay làm gì tiếp theo?';
      return {
        decision: { kind: 'CHAT' },
        answerText: message,
        pendingIntent: activePendingIntent ? { ...activePendingIntent, status: 'TERMINAL_CANCELLED' } : undefined,
      };
    }

    const query = normalizeCompanionQuery(text);
    const saveGuidance = /^(?:cach\b|huong\s+dan\b|chi\s+(?:toi|em|ban)\s+cach\b|lam\s+sao\b|how\b)/u.test(query)
      && /\b(?:luu|sao\s+chep|copy|save)\b/u.test(query)
      && /\b(?:my\s+roadmap|roadmap\s+cua\s+toi|lo\s+trinh\s+cua\s+toi)\b/u.test(query);
    if (saveGuidance || /\b(?:ban\s+khong\s+giup\s+toi\s+luu\s+duoc\s+sao|sao\s+khong\s+luu\s+luon|sao\s+ban\s+khong\s+luu)\b/ui.test(query)) {
      const message = 'Bạn có thể sao chép lộ trình công khai vào My Roadmap. Hãy chọn lộ trình, yêu cầu sao chép rồi mở bản xem trước để kiểm tra; lộ trình chỉ được lưu sau khi bạn bấm xác nhận trên giao diện.';
      return { decision: { kind: 'CHAT' }, answerText: message, pendingIntent: activePendingIntent };
    }

    if (isAmbiguousActionRequest(text)) {
      const message = 'Bạn muốn thêm nội dung hay Skill nào vào lộ trình nào trong My Roadmap của bạn? Bạn vui lòng cho mình biết tên lộ trình cá nhân và kỹ năng muốn thêm nhé.';
      return {
        decision: { kind: 'CLARIFY', operation: 'APPEND', unresolvedFields: ['targetRoadmap', 'skillRoadmap'], message },
        answerText: message,
        pendingIntent: {
          operation: 'APPEND',
          unresolvedFields: ['targetRoadmap', 'skillRoadmap'],
          originatingTurnId: input.turnId,
          stateRevision: 1,
          status: 'NEEDS_CLARIFICATION',
        },
      };
    }

    if (isAssentQuery(text)) {
      if (activePendingIntent && activePendingIntent.status === 'READY_TO_PREVIEW') {
        if (activePendingIntent.operation === 'CLONE' && activePendingIntent.sourceRef) {
          const message = 'Mình đã chuẩn bị sẵn bản xem trước để sao chép lộ trình này vào My Roadmap của bạn. Bạn hãy nhấn nút "Chuẩn bị bản xem trước" trên thẻ đề xuất bên dưới để kiểm tra và xác nhận nhé; chưa có dữ liệu nào được lưu khi bạn chưa xác nhận.';
          return {
            decision: { kind: 'PREPARE_ROADMAP', destination: { kind: 'CLONE', sourceRoadmapId: activePendingIntent.sourceRef.id } },
            answerText: message,
            pendingIntent: activePendingIntent,
          };
        }
        if (activePendingIntent.operation === 'APPEND' && activePendingIntent.targetRoadmapId && activePendingIntent.skillRoadmapId) {
          const message = 'Mình đã xác định được Roadmap và Skill để bạn xem trước. Lộ trình chỉ được cập nhật sau khi bạn xác nhận trên giao diện.';
          return {
            decision: { kind: 'PREPARE_ROADMAP', destination: { kind: 'APPEND', roadmapId: activePendingIntent.targetRoadmapId, skillRoadmapId: activePendingIntent.skillRoadmapId } },
            answerText: message,
            pendingIntent: activePendingIntent,
          };
        }
        if (activePendingIntent.operation === 'CREATE' && activePendingIntent.goal) {
          const message = 'Mình sẽ chuẩn bị một đề xuất lộ trình để bạn xem trước và xác nhận; chưa có dữ liệu nào được lưu.';
          return {
            decision: { kind: 'PREPARE_ROADMAP', goal: activePendingIntent.goal, destination: { kind: 'CREATE' } },
            answerText: message,
            pendingIntent: activePendingIntent,
          };
        }
      }
      if (activePendingIntent && activePendingIntent.status === 'NEEDS_CLARIFICATION') {
        const message = 'Để chuẩn bị đề xuất, bạn vui lòng cho mình biết rõ hơn thông tin còn thiếu nhé.';
        return {
          decision: { kind: 'CLARIFY', operation: activePendingIntent.operation, unresolvedFields: activePendingIntent.unresolvedFields, message },
          answerText: message,
          pendingIntent: activePendingIntent,
        };
      }
      return {
        decision: { kind: 'CHAT' },
        answerText: 'Bạn đang đồng ý với nội dung nào? Hãy cho mình biết bạn muốn học gì hoặc thao tác gì nhé.',
      };
    }

    if (isCloneRequestCandidate(text)) {
      const candidates = actionOptions?.publicRoadmaps ?? [];
      if (candidates.length === 1) {
        const target = candidates[0]!;
        const message = `Mình đã chuẩn bị bản xem trước để bạn sao chép lộ trình ${target.title} vào My Roadmap. Bạn hãy kiểm tra đề xuất bên dưới và xác nhận trên giao diện; chưa có dữ liệu nào được lưu khi bạn chưa xác nhận.`;
        return {
          decision: { kind: 'PREPARE_ROADMAP', destination: { kind: 'CLONE', sourceRoadmapId: target.roadmapId } },
          answerText: message,
          pendingIntent: {
            operation: 'CLONE',
            sourceRef: { kind: 'PUBLIC_ROADMAP', id: target.roadmapId },
            unresolvedFields: [],
            originatingTurnId: input.turnId,
            stateRevision: 1,
            status: 'READY_TO_PREVIEW',
          },
        };
      }
      const message = candidates.length > 1
        ? `Có nhiều lộ trình công khai phù hợp (${candidates.map((candidate) => candidate.title).join(', ')}). Bạn muốn sao chép lộ trình nào?`
        : 'Bạn muốn sao chép lộ trình công khai nào vào My Roadmap? Hãy cho mình biết tên lộ trình.';
      return {
        decision: { kind: 'CLARIFY', operation: 'CLONE', unresolvedFields: ['sourceRoadmap'], message,
          ...(candidates.length > 1 ? { candidateOptions: { publicRoadmaps: candidates.map(({ roadmapId, title }) => ({ roadmapId, title })) } } : {}) },
        answerText: message,
      };
    }

    if (isAppendRequestCandidate(text) && actionOptions && actionOptions.ownedRoadmaps.length > 1) {
      const message = `Bạn có nhiều lộ trình phù hợp (${actionOptions.ownedRoadmaps.map((r) => r.title).join(', ')}). Bạn muốn thêm vào lộ trình nào?`;
      return {
        decision: {
          kind: 'CLARIFY',
          operation: 'APPEND',
          unresolvedFields: ['roadmapId'],
          message,
          candidateOptions: { ownedRoadmaps: actionOptions.ownedRoadmaps.map((r) => ({ roadmapId: r.roadmapId, title: r.title })) },
        },
        answerText: message,
        pendingIntent: {
          operation: 'APPEND',
          unresolvedFields: ['roadmapId'],
          originatingTurnId: input.turnId,
          stateRevision: 1,
          status: 'NEEDS_CLARIFICATION',
        },
      };
    }

    if (!activePendingIntent) {
      const matched = this.optimizer.matchDeterministicIntent({
        agent: 'AGENT_1_COMPANION',
        text,
        actorContext: {
          authenticated: true,
          role: input.actor.userRole,
          ...(input.activeContextTitle ? { activeContextTitle: input.activeContextTitle } : {}),
        },
      });
      if (matched) {
        return {
          decision: { kind: 'CHAT' },
          answerText: matched.text,
        };
      }
    }

    return undefined;
  }

  private async assertProviderCapacity(capability: 'companion-text' | 'operator-decision',
    backupConsent?: CompanionBackupConsentGrant): Promise<void> {
    try { await this.provider.assertAvailableForNewWork(capability, backupConsent); }
    catch (error) {
      if (record(error) && (error.code === 'QUOTA_EXCEEDED' || error.httpStatus === 429)) throw operatorError('QUOTA_EXCEEDED', 429);
      throw operatorError('UNAVAILABLE', 503);
    }
  }

  private requiresCompanionCapacity(actor: TaskActor, request: CreateCompanionTextTurnRequest): boolean {
    if (request.mode === 'PRACTICE') return false;
    const text = request.text;
    const hasImages = Boolean(request.imageRefs?.length);
    const isActionCandidate = (isAppendRequestCandidate(text) || isCloneRequestCandidate(text) || isAmbiguousActionRequest(text)
      || isCreateRoadmapRequestCandidate(text))
      && !isAssentQuery(text) && !isDissentQuery(text) && !isUnsupportedCandidate(text);
    if (!hasImages && this.resolveCompanionIntent({ text, actor, contextRefs: request.contextRefs, turnId: request.requestId })) return false;
    return true;
  }

  private backupHoldAdmissionGrant(request: CreateCompanionTextTurnRequest): CompanionBackupConsentGrant | undefined {
    if (process.env.NEXEDU_INFERENCE_FALLBACK_ENABLED !== 'true' || !request.backupConsent || request.mode === 'PRACTICE'
      || request.imageRefs?.length) return undefined;
    const text = request.text;
    const actionCandidate = (isAppendRequestCandidate(text) || isCloneRequestCandidate(text) || isAmbiguousActionRequest(text)
      || isCreateRoadmapRequestCandidate(text)) && !isAssentQuery(text) && !isDissentQuery(text) && !isUnsupportedCandidate(text);
    if (actionCandidate || isReadMyRoadmapsRequest(text) || request.contextRefs?.some((ref: CompanionContextRef) =>
      !['PUBLIC_ROADMAP', 'SKILL_ROADMAP', 'ITEM'].includes(ref.kind))) return undefined;
    return request.backupConsent;
  }

  private async continueLegacyRoadmapRead(lease: CompanionLease, actor: TaskActor, text: string, input: CompanionGenerationInput,
    generated: CompanionGenerationResult, profileVersion: string, revision: number, signal: AbortSignal,
    deadlineAt: string, contextRefs?: CompanionContextRef[], initialGenerations = 1): Promise<void> {
    await this.continueInitialReadDecision(lease, actor, text, input, { kind: 'READ', calls: [
      { name: 'search_owned_roadmaps', args: { status: 'ACTIVE', limit: 20 } },
    ] }, generated, profileVersion, revision, signal, deadlineAt, { kind: 'READ_MY_ROADMAPS' }, contextRefs, initialGenerations);
  }

  private async continueInitialReadDecision(lease: CompanionLease, actor: TaskActor, text: string, input: CompanionGenerationInput,
    decision: CompanionReadDecisionV1, generated: CompanionGenerationResult, profileVersion: string, revision: number,
    signal: AbortSignal, deadlineAt: string, legacyActionDecision?: CompanionActionDecision,
    contextRefs?: CompanionContextRef[], initialGenerations = 1): Promise<void> {
    const legacyRequestId = deriveCompanionCapabilityRequestId(lease.ownerId, lease.turnId);
    if (initialGenerations === 1) await this.adoptLegacyReadPhase(lease, legacyRequestId, serviceBodyHash(input), generated.dispatch.state, generated.usage);
    const generation = companionGenerationInputSchema.parse(input);
    await this.executeReadTurn(lease, actor, text, profileVersion, revision, signal, {
      generation, observations: [], searches: [], initialDecision: decision,
      initialDispatchState: generated.dispatch.state, initialUsage: generated.usage,
      initialProviderMode: companionProviderMode(generated.dispatch.provider),
      legacyActionDecision, contextRefs: contextRefs ?? [], phase: 'DECIDE', generationCount: initialGenerations, readCount: 0, revision,
    }, deadlineAt);
  }

  private async continuePriorReadFollowup(lease: CompanionLease, actor: TaskActor, text: string, profileVersion: string,
    revision: number, signal: AbortSignal, deadlineAt: string, previous: LearningCompanionTurn[],
    messages: CompanionGenerationInput['messages'] = []): Promise<boolean> {
    const latestStored = previous[0] && storedAnswerEnvelope(previous[0].result);
    if (!latestStored?.readState?.readView) return false;
    const compositionSources = new Map<string, { turnId: string; revision: number; fingerprint: string }>();
    const priorReadSources = new Map<string, CompanionReadStoredState>();
    const priorTurns: PriorReadTurn[] = previous.flatMap((turn) => {
      if (turn.ownerId !== lease.ownerId || turn.conversationId !== lease.conversationId) return [];
      const stored = storedAnswerEnvelope(turn.result);
      const state = stored?.readState;
      const view = state?.readView ?? stored?.readView;
      const search = state?.searches[0];
      if (!view || !search || (search.capability !== 'search_public_roadmaps' && search.capability !== 'search_owned_roadmaps')) return [];
      const rawArgs = { ...search.args, ...(search.cursor ? { cursor: search.cursor } : {}) };
      const parsedArgs = search.capability === 'search_owned_roadmaps'
        ? agentOwnedRoadmapReadArgsV1Schema.safeParse(rawArgs) : agentPublicRoadmapReadArgsV1Schema.safeParse(rawArgs);
      if (!parsedArgs.success) return [];
      const sourceKey = serviceBodyHash({ actorId: turn.ownerId, conversationId: turn.conversationId,
        readView: view, searchArgs: parsedArgs.data });
      if (state && !priorReadSources.has(sourceKey)) priorReadSources.set(sourceKey, state);
      const composition = storedComposition(turn.result);
      if (!compositionSources.has(sourceKey) && composition?.id === turn.id && composition.origin.turnId === turn.id
        && composition.origin.conversationId === turn.conversationId && composition.status === 'WAITING_INPUT'
        && !composition.selection && !composition.selectionReceipt
        && composition.displayedSetFingerprint === displayedCompositionFingerprint(view)) {
        compositionSources.set(sourceKey, { turnId: composition.id, revision: composition.revision,
          fingerprint: composition.displayedSetFingerprint });
      }
      const selectedRefs = (state?.selectedRefs ?? []).filter((ref) => state?.observations.some((observation) =>
        (observation.capability === 'read_owned_roadmap' || observation.capability === 'read_public_roadmap')
        && observation.page.status === 'OK' && observation.page.provenance.entityRefs.some((candidate) => JSON.stringify(candidate) === JSON.stringify(ref))));
      return [{ actorId: turn.ownerId, conversationId: turn.conversationId, readView: view,
        searchArgs: parsedArgs.data, ...(state?.requestedRefs ? { requestedRefs: state.requestedRefs } : {}), selectedRefs }];
    });
    let validated: { observation: AgentReadObservationV1; search: CompanionReadSearchState; readView: CompanionReadViewV1 } | undefined;
    let continuityFailure: 'STALE_TASK' | 'QUOTA_EXCEEDED' | 'SOURCE_UNAVAILABLE' | undefined;
    const followup = await this.prisma.learningCompanionTurn.findUnique({ where: { id: lease.turnId } });
    const checkpoint = storedReadCheckpoint(followup?.result);
    const revalidationCallId = deriveCompanionReadRequestId(lease.ownerId, lease.turnId, 'DECIDE');
    const resolution = await resolvePriorReadView({ text, actorId: lease.ownerId, conversationId: lease.conversationId, priorTurns,
      revalidate: async (view, searchArgs) => {
        const sourceKey = serviceBodyHash({ actorId: lease.ownerId, conversationId: lease.conversationId, readView: view, searchArgs });
        const compositionSource = compositionSources.get(sourceKey);
        if (compositionSource) {
          if (!await this.persistCompositionRefForFollowup(lease, compositionSource)) {
            continuityFailure = 'STALE_TASK';
            return false;
          }
        }
        const capability = view.searchCapability;
        const checkpointObservation = compositionSource && checkpoint?.observations.find((observation) =>
          observation.callId === revalidationCallId && observation.capability === capability
          && observation.argsHash === serviceBodyHash(searchArgs));
        let rawPage: unknown;
        if (checkpointObservation) rawPage = checkpointObservation.page;
        else {
          if (compositionSource) {
            try {
              if (!await this.reserveCompositionToolForTurn(lease, revalidationCallId, capability === 'search_owned_roadmaps', true)) {
                continuityFailure = 'QUOTA_EXCEEDED';
                return false;
              }
            } catch {
              continuityFailure = 'STALE_TASK';
              return false;
            }
          }
          try {
            rawPage = capability === 'search_owned_roadmaps'
              ? await this.contexts?.queryUserRoadmaps(actor, signal, agentOwnedRoadmapReadArgsV1Schema.parse(searchArgs))
              : await this.publicPageReader(agentPublicRoadmapReadArgsV1Schema.parse(searchArgs), signal);
          } catch {
            if (signal.aborted) throw signal.reason;
            rawPage = { version: 1, status: 'UNAVAILABLE', safeReason: 'SOURCE_UNAVAILABLE', retryable: false };
          }
        }
        const pageSchema = agentReadPageV1Schema(agentRoadmapReadSummaryV1Schema);
        const parsed = pageSchema.safeParse(rawPage);
        if (!parsed.success || (parsed.data.status !== 'OK' && parsed.data.status !== 'NO_MATCH')) {
          if (compositionSource) continuityFailure = 'SOURCE_UNAVAILABLE';
          return false;
        }
        const page = parsed.data;
        const baseArgs = { ...searchArgs } as Record<string, unknown>;
        const cursor = typeof baseArgs.cursor === 'string' ? baseArgs.cursor : undefined;
        delete baseArgs.cursor;
        const fingerprint = serviceBodyHash({ capability, args: baseArgs, sourceFingerprint: page.provenance.revisionOrFingerprint });
        if (fingerprint !== view.queryFingerprint) {
          if (compositionSource) continuityFailure = 'SOURCE_UNAVAILABLE';
          return false;
        }
        const observation = this.parseReadObservation(capability, searchArgs, page, compositionSource ? revalidationCallId : undefined);
        if (!observation) {
          if (compositionSource) continuityFailure = 'SOURCE_UNAVAILABLE';
          return false;
        }
        validated = { observation, readView: view,
          search: { capability, args: baseArgs, queryFingerprint: fingerprint, ...(cursor ? { cursor } : {}) } };
        if (compositionSource && !checkpointObservation) {
          try {
            await this.saveReadCheckpoint(lease, { observations: [observation], searches: [validated.search], readView: view });
          } catch {
            continuityFailure = 'STALE_TASK';
            return false;
          }
        }
        return true;
      } });
    if (resolution.kind === 'NOT_APPLICABLE') return false;
    if (continuityFailure) {
      await this.finish(lease, 'FAILED', continuityFailure, 'NOT_SENT');
      return true;
    }
    if (resolution.kind === 'UNRESOLVED' || !validated) {
      const answer = companionDraftAnswerSchema.parse({ groundingStatus: 'GENERAL', blocks: [{
        text: 'Mình chưa thể xác định lộ trình bạn đang nhắc tới. Bạn có thể tìm lại danh sách hoặc nêu rõ tên lộ trình.',
        evidence: 'GENERAL', citationRefs: [],
      }] });
      const bundle = companionKnowledgeBundleSchema.parse({ query: text, passages: [], relatedResources: [], retrievalReason: 'NO_MATCH' });
      await this.finish(lease, 'COMPLETED', undefined, 'NOT_SENT', answer, undefined, bundle,
        false, undefined, undefined, undefined, undefined, validated ? { observations: [validated.observation], searches: [validated.search],
          readView: validated.readView } : undefined);
      return true;
    }
    const requestedTargets = resolution.requestedRefs?.length ? resolution.requestedRefs
      : resolution.selectedRefs.length ? resolution.selectedRefs : undefined;
    const validatedSearchArgs = { ...validated.search.args, ...(validated.search.cursor ? { cursor: validated.search.cursor } : {}) };
    const sourceKey = serviceBodyHash({ actorId: lease.ownerId, conversationId: lease.conversationId,
      readView: resolution.readView, searchArgs: validatedSearchArgs });
    const priorReadState = priorReadSources.get(sourceKey);
    const publicSnapshotFingerprint = publicSnapshotFingerprintOf([validated.observation]);
    const cacheMatchesSnapshot = publicSnapshotFingerprint !== undefined && priorReadState?.publicSnapshotFingerprint !== undefined
      && priorReadState.publicSnapshotFingerprint === publicSnapshotFingerprint;
    const cachedDetails: CompanionReadDetailState[] = [];
    const cachedDetailObservations: AgentReadObservationV1[] = [];
    if (cacheMatchesSnapshot) for (const ref of requestedTargets ?? []) {
      if (ref.kind !== 'PUBLIC_ROADMAP' && ref.kind !== 'SKILL_ROADMAP') continue;
      const detail = priorReadState.details?.find((candidate) => candidate.capability === 'read_public_roadmap'
        && candidate.roadmapId === ref.id);
      if (!detail) continue;
      const args = { roadmapId: detail.roadmapId, ...detail.args };
      const observation = priorReadState.observations.find((candidate) => candidate.capability === 'read_public_roadmap'
        && candidate.argsHash === serviceBodyHash(args) && candidate.page.status === 'OK'
        && candidate.page.provenance.owner === 'COURSE' && candidate.page.provenance.exportDisposition === 'GENERAL'
        && candidate.page.provenance.revisionOrFingerprint === publicSnapshotFingerprint
        && candidate.page.provenance.entityRefs.filter((entity) => entity.kind !== 'ITEM').length === 1
        && candidate.page.provenance.entityRefs.some((entity) => entity.kind === ref.kind && entity.id === ref.id));
      if (!observation) continue;
      cachedDetails.push(detail);
      cachedDetailObservations.push(observation);
    }
    const reusableRefKeys = new Set(cachedDetails.map((detail) => {
      const ref = requestedTargets?.find((candidate) => candidate.id === detail.roadmapId)!;
      return contextRefKey({ kind: ref.kind, id: ref.id });
    }));
    const cachedSelectedRefs = requestedTargets?.filter((ref) => cachedDetails.some((detail) => detail.roadmapId === ref.id
      && detail.capability === (ref.kind === 'MY_ROADMAP' ? 'read_owned_roadmap' : 'read_public_roadmap'))) ?? [];
    const selectedContextRefs = cachedSelectedRefs.flatMap((ref): CompanionContextRef[] =>
      ref.kind === 'MY_ROADMAP' || ref.kind === 'PUBLIC_ROADMAP' || ref.kind === 'SKILL_ROADMAP' ? [{ kind: ref.kind, id: ref.id }] : []);
    const cachedPassages = cacheMatchesSnapshot ? (priorReadState.passages ?? []).filter((passage) => passage.target.kind === 'CONTEXT'
      && reusableRefKeys.has(contextRefKey(passage.target.ref))) : [];
    const cachedCitations = cacheMatchesSnapshot ? (priorReadState.citations ?? []).filter((citation) => reusableRefKeys.has(contextRefKey(citation.ref))
      && cachedPassages.some((passage) => passage.target.kind === 'CONTEXT' && contextRefKey(passage.target.ref) === contextRefKey(citation.ref)
        && passage.target.fingerprint === citation.fingerprint)) : [];
    const generation = companionGenerationInputSchema.parse({ approvedProfile: { id: 'companion.default', version: profileVersion },
      query: text, messages, passages: cachedPassages, retrievalReason: cachedPassages.length ? 'MATCH' : 'NO_MATCH', readView: resolution.readView });
    await this.executeReadTurn(lease, actor, text, profileVersion, revision, signal, {
      generation, observations: [validated.observation, ...cachedDetailObservations], searches: [validated.search], readView: resolution.readView,
      details: cachedDetails, passages: cachedPassages, citations: cachedCitations, publicSnapshotFingerprint,
      requestedRefs: requestedTargets,
      selectedRefs: cachedSelectedRefs, contextRefs: selectedContextRefs, phase: 'DECIDE', generationCount: 0,
      readCount: 1, revision,
    }, deadlineAt);
    return true;
  }

  private async persistCompositionRefForFollowup(lease: CompanionLease, source: { turnId: string; revision: number; fingerprint: string }): Promise<boolean> {
      const ref = companionCompositionRefV1Schema.parse({ turnId: source.turnId, revision: source.revision });
    return this.prisma.$transaction(async (tx) => {
      await operatorAdmissionLock(tx);
      const conversation = await this.lockConversation(tx, lease.conversationId);
      if (conversation.ownerId !== lease.ownerId || conversation.status !== 'ACTIVE' || conversation.payloadExpiresAt <= new Date()) return false;
      const ids = [lease.turnId, source.turnId].sort();
      const turns = new Map<string, LearningCompanionTurn>();
      for (const id of ids) turns.set(id, await lockCompanionTurn(tx, id));
      const followup = turns.get(lease.turnId)!;
      const origin = turns.get(source.turnId)!;
      assertCompanionLease(followup, lease);
      const composition = storedComposition(origin.result);
      if (origin.ownerId !== lease.ownerId || origin.conversationId !== lease.conversationId || origin.status !== 'COMPLETED'
        || origin.payloadExpiresAt <= new Date() || !composition || composition.revision !== source.revision
        || composition.id !== origin.id || composition.origin.turnId !== origin.id || composition.origin.conversationId !== lease.conversationId
        || composition.status !== 'WAITING_INPUT' || composition.selection || composition.selectionReceipt
        || composition.displayedSetFingerprint !== source.fingerprint
        || origin.id === followup.id) return false;
      const input = record(followup.input) ? followup.input : {};
      const previousRef = companionCompositionRefV1Schema.safeParse(input.compositionRef);
      if (previousRef.success && (previousRef.data.turnId !== ref.turnId || previousRef.data.revision > ref.revision)) return false;
      if (!previousRef.success && Object.hasOwn(input, 'compositionRef')) return false;
      const active = startCompositionActiveSegment(composition);
      if (active !== composition) {
        const changedOrigin = await tx.learningCompanionTurn.updateMany({ where: { id: origin.id, ownerId: lease.ownerId,
          conversationId: lease.conversationId, status: 'COMPLETED', revision: origin.revision }, data: {
          result: operatorJson({ ...(record(origin.result) ? origin.result : {}), composition: active }), revision: { increment: 1 },
        } });
        if (!changedOrigin.count) throw operatorError('STALE_TASK');
      }
      const nextRef = companionCompositionRefV1Schema.parse({ turnId: source.turnId, revision: active.revision });
      if (previousRef.success && previousRef.data.revision === nextRef.revision) return true;
      const changed = await tx.learningCompanionTurn.updateMany({ where: { id: followup.id, ownerId: lease.ownerId,
        conversationId: lease.conversationId, writerGeneration: lease.writerGeneration, leaseToken: lease.leaseToken,
        workerSlot: lease.workerSlot, status: 'RUNNING', revision: followup.revision }, data: {
        input: operatorJson({ ...input, compositionRef: nextRef }), revision: { increment: 1 },
      } });
      if (!changed.count) throw operatorError('STALE_TASK');
      await tx.learningCompanionConversation.update({ where: { id: conversation.id }, data: { revision: { increment: 1 } } });
      return true;
    }, { timeout: 15_000 });
  }

  private async persistTopicCompositionState(actor: TaskActor, conversationId: string, snapshot: LearningCompanionTurn,
    composition: AgentCompositionV1, state: 'CANCELLED' | 'UNKNOWN' | 'PARTIAL'): Promise<void> {
    const locator = readCompanionRecoveryLocator(snapshot.usageJournal);
    await this.prisma.$transaction(async (tx) => {
      await operatorAdmissionLock(tx);
      const conversation = await this.lockConversation(tx, conversationId);
      if (conversation.ownerId !== actor.userId || conversation.status !== 'ACTIVE' || conversation.payloadExpiresAt <= new Date()) return;
      const turn = await lockCompanionTurn(tx, snapshot.id);
      const current = storedComposition(turn.result);
      const currentLocator = readCompanionRecoveryLocator(turn.usageJournal);
      if (turn.ownerId !== actor.userId || turn.conversationId !== conversationId || turn.status !== 'COMPLETED'
        || turn.revision !== snapshot.revision || !current || current.revision !== composition.revision
        || serviceBodyHash(currentLocator ?? null) !== serviceBodyHash(locator ?? null)) return;
      const stepState: Record<string, AgentCompositionV1['steps'][number]['state']> = state === 'CANCELLED'
        ? { prepare: 'CANCELLED', confirm: 'CANCELLED' }
        : state === 'UNKNOWN' ? { prepare: 'COMPLETED', confirm: 'UNKNOWN', verify: 'UNKNOWN', report: 'WAITING_INPUT' }
          : { prepare: 'COMPLETED', confirm: 'COMPLETED', verify: 'PARTIAL', report: 'WAITING_INPUT' };
      const next = agentCompositionV1Schema.parse({ ...current, revision: current.revision + 1, status: state,
        activeStartedAt: undefined, selectionReceipt: undefined,
        steps: current.steps.map((step) => step.id in stepState ? { ...step, state: stepState[step.id]! } : step) });
      await tx.learningCompanionTurn.update({ where: { id: turn.id }, data: {
        result: operatorJson({ ...(record(turn.result) ? turn.result : {}), composition: next }), revision: { increment: 1 },
      } });
      await tx.learningCompanionConversation.update({ where: { id: conversationId }, data: { revision: { increment: 1 } } });
    }, { timeout: 15_000 });
  }

  private async reserveCompositionChildCancellation(actor: TaskActor, conversationId: string, snapshot: LearningCompanionTurn,
    composition: AgentCompositionV1, childTaskId: string): Promise<{ turn: LearningCompanionTurn; requestId: string } | undefined> {
    const snapshotLocator = readCompanionRecoveryLocator(snapshot.usageJournal);
    if (!composition.selection || !snapshotLocator || snapshotLocator.originTurnId !== snapshot.id || snapshotLocator.childTaskId !== childTaskId) return undefined;
    return this.prisma.$transaction(async (tx) => {
      await operatorAdmissionLock(tx);
      const conversation = await this.lockConversation(tx, conversationId);
      if (conversation.ownerId !== actor.userId || conversation.status !== 'ACTIVE' || conversation.payloadExpiresAt <= new Date()) return undefined;
      const turn = await lockCompanionTurn(tx, snapshot.id);
      const current = storedComposition(turn.result);
      const currentLocator = readCompanionRecoveryLocator(turn.usageJournal);
      if (turn.ownerId !== actor.userId || turn.conversationId !== conversationId || turn.status !== 'COMPLETED'
        || turn.revision !== snapshot.revision || !current || current.id !== turn.id || current.revision !== composition.revision
        || !current.selection
        || serviceBodyHash(currentLocator ?? null) !== serviceBodyHash(snapshotLocator)) return undefined;
      const journal = record(turn.usageJournal) ? turn.usageJournal : {};
      const rawReceipt = journal.compositionCancellation;
      if (rawReceipt !== undefined) {
        const parsed = compositionCancellationReceiptSchema.safeParse(rawReceipt);
        if (!parsed.success || parsed.data.parentTurnId !== turn.id || parsed.data.childTaskId !== childTaskId
          || parsed.data.compositionRevision > current.revision) return undefined;
        return { turn, requestId: parsed.data.requestId };
      }
      const receipt: CompositionCancellationReceipt = {
        version: 1, parentTurnId: turn.id, childTaskId, compositionRevision: current.revision,
        requestId: deriveCompositionCancellationRequestId(actor.userId, turn.id, childTaskId, current.revision),
      };
      const updatedTurn = await tx.learningCompanionTurn.update({ where: { id: turn.id }, data: {
        usageJournal: operatorJson({ ...journal, compositionCancellation: receipt }), revision: { increment: 1 },
      } });
      await tx.learningCompanionConversation.update({ where: { id: conversationId }, data: { revision: { increment: 1 } } });
      return { turn: updatedTurn, requestId: receipt.requestId };
    }, { timeout: 15_000 });
  }

  private async terminalizeCompositionsForTopicChange(actor: TaskActor, conversationId: string,
    previous: LearningCompanionTurn[]): Promise<void> {
    for (const snapshot of previous) {
      const composition = storedComposition(snapshot.result);
      if (!composition) continue;
      if (composition.selection && !['COMPLETED', 'CANCELLED', 'EXPIRED', 'FAILED', 'PARTIAL'].includes(composition.status)) {
        const locator = readCompanionRecoveryLocator(snapshot.usageJournal);
        if (composition.selection.operation === 'CLONE' && locator?.originTurnId === snapshot.id
          && locator.nativeCloneTurnId === snapshot.id) {
          let revocation: CloneRevocationResult;
          try { revocation = await this.revokeCloneProposal(actor.userId, locator.nativeCloneTurnId, snapshot.id, actor.traceId, true); }
          catch {
            await this.persistTopicCompositionState(actor, conversationId, snapshot, composition, 'UNKNOWN');
            continue;
          }
          if (revocation.status === 'CONFIRMED') {
            const reconciled = await this.reconcileNativeCloneCompositionAction(actor, conversationId, snapshot.id).catch(() => composition);
            if (reconciled && ['COMPLETED', 'CANCELLED', 'EXPIRED'].includes(reconciled.status)) continue;
            await this.persistTopicCompositionState(actor, conversationId, snapshot, composition,
              revocation.unresolved ? 'UNKNOWN' : 'PARTIAL');
            continue;
          }
          const reconciled = await this.reconcileNativeCloneCompositionAction(actor, conversationId, snapshot.id).catch(() => composition);
          if (reconciled && ['CANCELLED', 'EXPIRED'].includes(reconciled.status)) continue;
          await this.persistTopicCompositionState(actor, conversationId, snapshot, composition,
            ['ABSENT', 'CANCELLED', 'EXPIRED'].includes(revocation.status) ? 'CANCELLED' : 'UNKNOWN');
          continue;
        }
        if (composition.selection.operation !== 'CLONE' && locator?.originTurnId === snapshot.id && locator.childTaskId
          && this.contexts && this.operatorTasks) {
          let currentComposition = await this.loadComposition(actor, conversationId, snapshot.id).catch(() => undefined);
          let currentTurn = await this.prisma.learningCompanionTurn.findFirst({ where: { id: snapshot.id, ownerId: actor.userId, conversationId } });
          if (currentTurn) currentComposition = storedComposition(currentTurn.result) ?? currentComposition;
          if (!currentTurn || !currentComposition || ['COMPLETED', 'CANCELLED', 'EXPIRED', 'FAILED', 'PARTIAL'].includes(currentComposition.status)) continue;
          let state: 'CANCELLED' | 'UNKNOWN' = 'UNKNOWN';
          const cancellationReservation = await this.reserveCompositionChildCancellation(actor, conversationId, currentTurn,
            currentComposition, locator.childTaskId);
          if (!cancellationReservation) {
            await this.persistTopicCompositionState(actor, conversationId, currentTurn, currentComposition, 'UNKNOWN');
            continue;
          }
          currentTurn = cancellationReservation.turn;
          try {
            const requestId = cancellationReservation.requestId;
            const cancellation = await this.contexts.owner.cancelCompositionChild(actor.userId, locator.childTaskId,
              snapshot.id, conversationId, requestId, { traceId: actor.traceId });
            const exactRequestId = cancellation.invalidation.requestId;
            if (exactRequestId !== requestId || cancellation.ownerAck.requestId !== exactRequestId) throw new Error('OWNER_CANCELLATION_RECEIPT_MISMATCH');
            const cancelled = await this.operatorTasks.control(actor, locator.childTaskId, exactRequestId, {
              requestId: exactRequestId, expectedTaskRevision: cancellation.invalidation.expectedTaskRevision,
            }, 'cancel', cancellation.ownerAck, cancellation.invalidation);
            if (cancellation.ownerAck.status === 'CANCELLED' && cancelled.status === 'CANCELLED') state = 'CANCELLED';
            else if (cancellation.ownerAck.status === 'COMMITTED') {
              const reconciled = await this.loadComposition(actor, conversationId, snapshot.id).catch(() => undefined);
              if (reconciled && ['COMPLETED', 'CANCELLED', 'EXPIRED'].includes(reconciled.status)) continue;
              if (reconciled?.status === 'PARTIAL') continue;
            }
          } catch {
            state = 'UNKNOWN';
          }
          await this.persistTopicCompositionState(actor, conversationId, currentTurn, currentComposition, state);
          continue;
        }
        // Without a strict child binding or Owner cancellation proof, retain uncertainty rather than claim a cancellation.
        await this.persistTopicCompositionState(actor, conversationId, snapshot, composition, 'UNKNOWN');
        continue;
      }
      if (composition.status !== 'WAITING_INPUT' || composition.selection) continue;
      await this.prisma.$transaction(async (tx) => {
        await operatorAdmissionLock(tx);
        const conversation = await this.lockConversation(tx, conversationId);
        if (conversation.ownerId !== actor.userId || conversation.status !== 'ACTIVE' || conversation.payloadExpiresAt <= new Date()) return;
        const turn = await lockCompanionTurn(tx, snapshot.id);
        const current = storedComposition(turn.result);
        const currentLocator = readCompanionRecoveryLocator(turn.usageJournal);
        const snapshotLocator = readCompanionRecoveryLocator(snapshot.usageJournal);
        if (turn.ownerId !== actor.userId || turn.conversationId !== conversationId || turn.status !== 'COMPLETED'
          || turn.revision !== snapshot.revision || !current || current.revision !== composition.revision
          || current.status !== 'WAITING_INPUT' || current.selection
          || serviceBodyHash(currentLocator ?? null) !== serviceBodyHash(snapshotLocator ?? null)) return;
        const settled = settleCompositionActiveSegment(current) ?? agentCompositionV1Schema.parse({ ...current,
          revision: current.revision + 1, activeStartedAt: undefined, budget: { ...current.budget, activeUsedMs: 120_000 } });
        const terminal = terminalizeCompositionSelection(settled);
        await tx.learningCompanionTurn.update({ where: { id: turn.id }, data: {
          result: operatorJson({ ...(record(turn.result) ? turn.result : {}), composition: terminal }), revision: { increment: 1 },
        } });
        await tx.learningCompanionConversation.update({ where: { id: conversationId }, data: { revision: { increment: 1 } } });
      }, { timeout: 15_000 });
    }
  }

  private async adoptLegacyReadPhase(lease: CompanionLease, requestId: string, inputHash: string,
    dispatchState: CompanionDispatchState, usage: OperatorUsage): Promise<void> {
    let projection: Awaited<ReturnType<NonNullable<CompanionAnswerGenerator['getUsageProjection']>>> | undefined;
    if (this.provider.getUsageProjection) {
      try { projection = await this.provider.getUsageProjection(requestId); } catch { /* The settled provider result remains the source of dispatch certainty. */ }
    }
    await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM ai_runtime_authorities WHERE id = 'ai' FOR UPDATE`;
      await operatorAdmissionLock(tx);
      const turn = await lockCompanionTurn(tx, lease.turnId);
      assertCompanionLease(turn, lease);
      const correlationId = safeCompanionTraceId(record(turn.input) ? turn.input.traceId : undefined, turn.id);
      const storedComp = storedComposition(turn.result);
      let updatedComp = storedComp ? recordCompositionGeneration(storedComp, requestId,
        projection?.generateDispatchState ?? dispatchState) : undefined;
      if (updatedComp && projection?.physicalPhases) updatedComp = reconcileCompositionProviderPhases(updatedComp, projection.physicalPhases);
      const compositionData = updatedComp ? { result: operatorJson({ ...(record(turn.result) ? turn.result : {}), composition: updatedComp }),
        revision: { increment: 1 } } : {};
      const existing = parseBudgetJournal(turn.usageJournal);
      if (isCompanionFallbackJournalV3(existing)) throw operatorError('INTEGRITY_FAILURE');
      if (isCompanionBudgetJournalV2(existing)) {
        const prior = journalRequest(existing, 'DECIDE');
        if (!prior || prior.requestId !== requestId || prior.inputHash !== inputHash) throw operatorError('INTEGRITY_FAILURE');
        const certainty = projection?.dispatchCertainty ?? projection?.generateDispatchState ?? dispatchState;
        const requests = existing.requests.map((request) => request.phase !== 'DECIDE' ? request : {
          ...request, dispatchCertainty: certainty,
          attemptIds: projection?.attemptIds.slice(0, 8) ?? request.attemptIds,
          reservedUsdMicros: projection?.reservedUsdMicros ?? request.reservedUsdMicros,
          actualUsdMicros: projection?.actualUsdMicros ?? request.actualUsdMicros,
          inputTokens: usage.inputTokens, outputTokens: usage.outputTokens,
        });
        const journal: CompanionBudgetJournalV2 = { ...existing, correlationId, phase: journalDispatchState({ ...existing, requests }), requests,
          totals: readJournalTotals(requests) };
        const updated = await tx.learningCompanionTurn.updateMany({ where: { id: turn.id, writerGeneration: lease.writerGeneration,
          leaseToken: lease.leaseToken, workerSlot: lease.workerSlot, status: 'RUNNING' }, data: {
          ...compositionData,
          usageJournal: operatorJson(journal), dispatchState: journalDispatchState(journal),
        } });
        if (!updated.count) throw operatorError('STALE_TASK');
        return;
      }
      if (!existing || existing.requestId !== requestId) throw operatorError('INTEGRITY_FAILURE');
      const certainty = projection?.dispatchCertainty ?? projection?.generateDispatchState ?? dispatchState;
      const first: CompanionReadJournalRequest = { phase: 'DECIDE', requestId, inputHash, dispatchCertainty: certainty,
        attemptIds: projection?.attemptIds.slice(0, 8) ?? existing.attemptIds?.slice(0, 8) ?? [],
        reservedUsdMicros: projection?.reservedUsdMicros ?? existing.reservedUsdMicros ?? '0',
        actualUsdMicros: projection?.actualUsdMicros ?? existing.actualUsdMicros ?? '0',
        inputTokens: usage.inputTokens, outputTokens: usage.outputTokens };
      const journal: CompanionBudgetJournalV2 = { version: 2, requestId, phase: certainty, activePhase: 'DECIDE',
        requests: [first], totals: readJournalTotals([first]), providerMode: this.config.mode, correlationId };
      const updated = await tx.learningCompanionTurn.updateMany({ where: { id: turn.id, writerGeneration: lease.writerGeneration,
        leaseToken: lease.leaseToken, workerSlot: lease.workerSlot, status: 'RUNNING' }, data: {
        ...compositionData,
        usageJournal: operatorJson(journal), dispatchState: certainty,
      } });
      if (!updated.count) throw operatorError('STALE_TASK');
    }, { timeout: 15_000 });
  }

  private async closeUnifiedRunInTx(tx: PrismaTypes.TransactionClient, turnId: string, writerGeneration: number, status: 'FAILED' | 'UNKNOWN') {
    if (typeof tx.aiUnifiedRun?.updateMany === 'function') {
      await tx.aiUnifiedRun.updateMany({
        where: { turnId, status: { in: ['QUEUED', 'RUNNING'] }, writerGeneration },
        data: { status },
      });
    }
  }

  private async reconcileTurnDispatch(turn: LearningCompanionTurn): Promise<CompanionTurnReconciliation> {
    const journal = parseBudgetJournal(turn.usageJournal);
    const snapshotHash = serviceBodyHash(turn.usageJournal ?? null);
    if (isCompanionFallbackJournalV3(journal) && this.provider.getUsageProjection) {
      const reconciled = await this.reconcileFallbackJournal(journal);
      return { snapshotHash, journal: reconciled, dispatchState: journalDispatchState(reconciled) };
    }
    if (!journal || !isCompanionBudgetJournalV2(journal)) {
      if (typeof this.prisma.aiUnifiedRun?.findUnique === 'function') {
        const unifiedRun = await this.prisma.aiUnifiedRun.findUnique({ where: { turnId: turn.id }, select: { id: true, status: true } });
        if (unifiedRun) {
          const steps = typeof this.prisma.aiRunStepReservation?.findMany === 'function'
            ? await this.prisma.aiRunStepReservation.findMany({ where: { runId: unifiedRun.id }, select: { status: true } })
            : [];
          const dispatchState: CompanionDispatchState = steps.some((step) => ['UNKNOWN', 'SENT', 'RESERVED'].includes(step.status))
            ? 'UNKNOWN'
            : steps.some((step) => step.status === 'SETTLED')
              ? 'SENT'
              : (turn.dispatchState as CompanionDispatchState);
          return { snapshotHash, ...(journal ? { journal } : {}), dispatchState };
        }
      }
      return { snapshotHash, ...(journal ? { journal } : {}), dispatchState: turn.dispatchState as CompanionDispatchState };
    }
    let reconciled: CompanionBudgetJournalV2 = journal;
    if (this.provider.getUsageProjection) {
      reconciled = await reconcileCompanionReadJournal(journal as CompanionReadBudgetJournalV2,
        (requestId) => this.provider.getUsageProjection!(requestId), isStructuredNotFound) as CompanionBudgetJournalV2;
    }
    return { snapshotHash, journal: reconciled, dispatchState: journalDispatchState(reconciled) };
  }

  private async reconcileFallbackJournal(journal: CompanionBudgetJournalV3): Promise<CompanionBudgetJournalV3> {
    if (!this.provider.getUsageProjection) return journal;
    const source: CompanionReadBudgetJournalV2 = { version: 2, requestId: journal.inferenceFallback.sourceRequestId,
      phase: requestsDispatchState(journal.requests), activePhase: journal.sourceActivePhase, requests: journal.requests,
      totals: journal.sourceTotals, providerMode: journal.providerMode ?? this.config.mode };
    const backup: CompanionReadBudgetJournalV2 = { version: 2, requestId: journal.inferenceFallback.activeRequestId,
      phase: requestsDispatchState(journal.backupRequests), activePhase: journal.activePhase, requests: journal.backupRequests,
      totals: journal.backupTotals, providerMode: journal.providerMode ?? this.config.mode };
    const [sourceReconciled, backupReconciled] = await Promise.all([
      reconcileCompanionReadJournal(source, (requestId) => this.provider.getUsageProjection!(requestId), isStructuredNotFound),
      reconcileCompanionReadJournal(backup, (requestId) => this.provider.getUsageProjection!(requestId), isStructuredNotFound),
    ]);
    return { ...journal, requests: sourceReconciled.requests, sourceTotals: sourceReconciled.totals,
      backupRequests: backupReconciled.requests, backupTotals: backupReconciled.totals,
      totals: readJournalTotals([...sourceReconciled.requests, ...backupReconciled.requests]),
      phase: requestsDispatchState([...sourceReconciled.requests, ...backupReconciled.requests]) };
  }

  async getBackgroundDispatchProof(turnId: string): Promise<{ snapshotHash: string; dispatchState: CompanionDispatchState; journal?: unknown }> {
    const turn = await this.prisma.learningCompanionTurn.findUnique({ where: { id: turnId } });
    if (!turn) throw new Error('BACKGROUND_TURN_MISSING');
    const reconciliation = await this.reconcileTurnDispatch(turn);
    return { snapshotHash: reconciliation.snapshotHash, dispatchState: reconciliation.dispatchState,
      ...(reconciliation.journal ? { journal: reconciliation.journal } : {}) };
  }

  private reconciledTurnDispatch(turn: LearningCompanionTurn, reconciliation?: CompanionTurnReconciliation): CompanionTurnReconciliation {
    if (reconciliation && reconciliation.snapshotHash === serviceBodyHash(turn.usageJournal ?? null)) return reconciliation;
    const journal = parseBudgetJournal(turn.usageJournal);
    return { snapshotHash: serviceBodyHash(turn.usageJournal ?? null), ...(journal ? { journal } : {}),
      dispatchState: journal ? journalDispatchState(journal) : turn.dispatchState as CompanionDispatchState };
  }

  private async fenceRunningTurn(tx: PrismaTypes.TransactionClient, turn: LearningCompanionTurn): Promise<LearningCompanionTurn | undefined> {
    if (turn.status !== 'RUNNING') return undefined;
    const fenced = await tx.learningCompanionTurn.updateMany({ where: { id: turn.id, writerGeneration: turn.writerGeneration,
      leaseToken: turn.leaseToken, workerSlot: turn.workerSlot, status: 'RUNNING' }, data: { leaseToken: { increment: 1 } } });
    if (!fenced.count) return undefined;
    const current = await tx.learningCompanionTurn.findUnique({ where: { id: turn.id } });
    return current ?? undefined;
  }

  private async executeReadTurn(lease: CompanionLease, actor: TaskActor, text: string, profileVersion: string,
    initialRevision: number, signal: AbortSignal, seed?: CompanionReadSeed, deadlineAt = new Date(Date.now() + this.config.turnTimeoutMs).toISOString()): Promise<void> {
    if (!this.provider.generateReadDecision && !seed?.initialDecision) {
      await this.finish(lease, 'FAILED', 'UNAVAILABLE', 'NOT_SENT');
      return;
    }
    const baseGeneration = seed?.generation ?? companionGenerationInputSchema.parse({ approvedProfile: { id: 'companion.default', version: profileVersion },
      query: text, messages: [], passages: [], retrievalReason: 'NO_MATCH' });
    let observations = seed?.observations ?? [];
    let searches = seed?.searches ?? [];
    let details = seed?.details ?? [];
    let readView = seed?.readView;
    let requestedRefs = seed?.requestedRefs;
    let contextRefs = seed?.contextRefs ?? [];
    let selectedRefs = seed?.selectedRefs ?? [];
    let passages = seed?.passages ?? [];
    let citations = seed?.citations ?? [];
    let publicSnapshotFingerprint = seed?.publicSnapshotFingerprint ?? publicSnapshotFingerprintOf(observations);
    let phase = seed?.phase ?? 'DECIDE';
    const publicOnly = seed?.publicOnly ?? false;
    let revision = seed?.revision ?? initialRevision;
    let readCount = seed?.readCount ?? 0;
    let generationCount = seed?.generationCount ?? 0;
    let initialDecision = seed?.initialDecision;
    let answerProviderMode = seed?.initialProviderMode ?? this.config.mode;
    const timeReadBoundary = async <T>(boundary: 'PRIMARY_INFERENCE' | 'BACKUP_INFERENCE' | 'PUBLIC_READ' | 'PUBLIC_EVIDENCE',
      run: () => Promise<T>): Promise<T> => {
      const startedAt = performance.now();
      try { return await run(); }
      finally {
        console.info('[CompanionService] Read boundary completed', { code: 'READ_BOUNDARY_TIMING',
          traceId: safeCompanionTraceId(actor.traceId, lease.turnId), turnId: lease.turnId, phase, boundary,
          durationMs: Math.round(performance.now() - startedAt) });
      }
    };
    const legacyActionDecision = seed?.legacyActionDecision;
    const checkpointState = (): CompanionReadStoredState => ({ observations, searches, details, requestedRefs, selectedRefs,
      contextRefs, passages, citations, publicSnapshotFingerprint, ...(readView ? { readView } : {}) });
    const blocked = new Set<string>();
    for (const observation of observations) if (['UNAVAILABLE', 'DENIED', 'STALE'].includes(observation.page.status)) blocked.add(observation.capability);
    const cachedSelectionReady = phase === 'DECIDE' && cachedPublicSelectionReady({ observations, searches, details,
      requestedRefs, selectedRefs, contextRefs, passages, citations, publicSnapshotFingerprint, ...(readView ? { readView } : {}) });
    let cachedCheckpointHash: string | undefined;
    if (cachedSelectionReady) {
      const checkpoint = checkpointState();
      revision = await this.saveReadCheckpoint(lease, checkpoint);
      cachedCheckpointHash = serviceBodyHash(checkpoint);
      phase = 'SYNTHESIZE';
    }

    const generationLimit = this.qualificationBudget?.companionGenerationLimit(3) ?? 3;
    while (generationCount < generationLimit) {
      if (signal.aborted) throw signal.reason ?? operatorError('STALE_TASK');
      let decision: CompanionReadDecisionV1;
      let dispatchState: CompanionDispatchState;
      let usage: OperatorUsage | undefined;
      if (initialDecision) {
        const parsedInitial = companionReadDecisionV1Schema.safeParse(initialDecision);
        initialDecision = undefined;
        if (!parsedInitial.success) {
          await this.finish(lease, 'FAILED', 'PROVIDER_RESPONSE_INVALID', seed?.initialDispatchState ?? 'SENT', undefined, seed?.initialUsage);
          return;
        }
        decision = parsedInitial.data;
        dispatchState = seed?.initialDispatchState ?? 'SENT';
        usage = seed?.initialUsage;
      } else {
        if (!this.provider.generateReadDecision) {
          await this.finish(lease, 'FAILED', 'UNAVAILABLE', 'NOT_SENT');
          return;
        }
      const providerBudgetMs = Date.parse(deadlineAt) - Date.now() - COMPANION_PROVIDER_RESERVE_MS;
      if (providerBudgetMs <= 0) {
        await this.finish(lease, 'FAILED', 'PROVIDER_TIMEOUT', 'NOT_SENT');
        return;
      }
      const allowedTools = phase === 'SYNTHESIZE' || cachedSelectionReady
        ? [] as const
        : (['search_public_roadmaps', 'read_public_roadmap', 'search_owned_roadmaps', 'read_owned_roadmap'] as const)
          .filter((name) => {
            if (publicOnly && name !== 'search_public_roadmaps' && name !== 'read_public_roadmap') return false;
            if (blocked.has(name)) return false;
            if (name.startsWith('read_') && requestedRefs?.length === 0) return false;
            if (name.startsWith('search_')) {
              if (!searches.length) return true;
              if (searches[0]!.capability !== name) return false;
              if (selectedRefs.length > 0) return false;
              const page = [...observations].reverse().find((entry) => entry.capability === name)?.page;
              return page?.status === 'OK' && Boolean(page.nextCursor);
            }
              return this.displayedReadRefs(observations, readView, contextRefs, selectedRefs).length > 0;
          });
      const generation = companionGenerationInputSchema.parse({ ...baseGeneration, passages,
        retrievalReason: passages.length ? 'MATCH' : 'NO_MATCH', ...(readView ? { readView } : {}) });
      const input = companionReadDecisionInputV1Schema.parse({ version: 1, phase, generation,
        displayedRefs: this.displayedReadRefs(observations, readView, contextRefs, selectedRefs),
        ...(requestedRefs !== undefined ? { requestedRefs } : {}),
        observations, allowedTools });
      const persisted = await this.prisma.learningCompanionTurn.findUnique({ where: { id: lease.turnId }, select: { usageJournal: true, input: true } });
      const persistedJournal = parseBudgetJournal(persisted?.usageJournal);
      const currentBackup = isCompanionFallbackJournalV3(persistedJournal) ? persistedJournal : undefined;
      const requestId = currentBackup ? deriveFallbackCapabilityRequestId('COMPANION', lease.turnId, phase,
        ({ DECIDE: 1, REFINE: 2, SYNTHESIZE: 3 } as const)[phase]) : deriveCompanionReadRequestId(lease.ownerId, lease.turnId, phase);
      const compositionSlot = await this.reserveCompositionGenerationForTurn(lease, { turnId: lease.turnId, requestId, phase });
      if (compositionSlot === null) {
        await this.finish(lease, 'FAILED', 'QUOTA_EXCEEDED', 'NOT_SENT');
        return;
      }
      const resumedFallback = currentBackup && (currentBackup.activePhase === phase
        ? currentBackup : await this.advanceBackupRead(lease, currentBackup, input, requestId));
      if (currentBackup && !resumedFallback) {
        await this.finish(lease, 'UNKNOWN', 'UNKNOWN_OUTCOME', 'UNKNOWN');
        return;
      }
      const prepared = resumedFallback ?? await this.prepareDispatch(lease, { phase, requestId, inputHash: serviceBodyHash(input),
        ...(cachedCheckpointHash ? { cachedCheckpointHash } : {}) });
      if (!prepared) return;
      let generated: Awaited<ReturnType<NonNullable<CompanionAnswerGenerator['generateReadDecision']>>>;
      let fallbackRecovered = false;
      const publicInference = (phase === 'SYNTHESIZE' || publicOnly && developmentSession()?.definition.operational)
        && this.backupReadIsPublic(input);
      const persistedInput = record(persisted?.input) ? persisted.input : undefined;
      const splitReadPrimary = !resumedFallback && publicInference
        && input.generation.retrievalReason !== 'SOURCE_UNAVAILABLE'
        && process.env.NEXEDU_INFERENCE_FALLBACK_ENABLED === 'true'
        && Boolean(this.provider.getBackupConsentProfile && this.provider.getUsageProjection && this.provider.lookupBackupRequest)
        && record(persistedInput?.backupConsent) && persistedInput.backupConsent.accepted === true;
      const primaryBudgetMs = splitReadPrimary ? Math.max(1, Math.floor(providerBudgetMs / 2)) : providerBudgetMs;
      const primaryDeadlineAt = splitReadPrimary ? new Date(Date.now() + primaryBudgetMs).toISOString() : deadlineAt;
      const deadline = timeoutSignal(signal, primaryBudgetMs);
      try {
        if (resumedFallback && isCompanionFallbackJournalV3(prepared)) {
          generated = await timeReadBoundary('BACKUP_INFERENCE', () => this.dispatchClaimedBackupReadDecision(
            lease, prepared, input, deadline.signal, revision, actor.traceId, deadlineAt, readCount));
          fallbackRecovered = true;
        } else {
          generated = await timeReadBoundary('PRIMARY_INFERENCE', () => this.provider.generateReadDecision!(input, deadline.signal, { actorId: lease.ownerId,
            conversationId: lease.conversationId, turnId: lease.turnId, requestId, turnRevision: revision,
            generation: ({ DECIDE: 1, REFINE: 2, SYNTHESIZE: 3 } as const)[phase],
            dataPolicy: observations.some((observation) => observation.page.status === 'OK' && observation.page.provenance.owner === 'LEARNING')
              || readView?.searchCapability === 'search_owned_roadmaps' ? 'OWNER_SCOPED_READ' : 'GENERAL',
            traceId: actor.traceId, deadlineAt: primaryDeadlineAt }));
        }
      } catch (error) {
        const failure = providerFailure(error);
        const state = failure.definitelyNotSent ? 'NOT_SENT' : (failure.usage || failure.definitivelySent) ? 'SENT' : 'UNKNOWN';
        if (resumedFallback) {
          await this.finish(lease, state === 'UNKNOWN' ? 'UNKNOWN' : 'FAILED',
            state === 'UNKNOWN' ? 'UNKNOWN_OUTCOME' : safeProviderFailureReason(error), state, undefined, failure.usage);
          return;
        }
        const claim = publicInference && input.generation.retrievalReason !== 'SOURCE_UNAVAILABLE'
          ? await this.claimInferenceFallback(lease, requestId, input.generation, phase, failure.usage, deadlineAt, true, input)
            .catch(() => undefined)
          : undefined;
        if (claim) {
          const backupBudgetMs = Math.max(1, Date.parse(deadlineAt) - Date.now() - COMPANION_PROVIDER_RESERVE_MS);
          const backupDeadline = timeoutSignal(signal, backupBudgetMs);
          try {
            generated = await timeReadBoundary('BACKUP_INFERENCE', () => this.dispatchClaimedBackupReadDecision(
              lease, claim, input, backupDeadline.signal, revision, actor.traceId, deadlineAt, readCount));
            fallbackRecovered = true;
          } catch (backupError) {
            const backupFailure = providerFailure(backupError);
            const backupState = backupFailure.definitelyNotSent ? 'NOT_SENT' : (backupFailure.usage || backupFailure.definitivelySent) ? 'SENT' : 'UNKNOWN';
            await this.finish(lease, backupState === 'UNKNOWN' ? 'UNKNOWN' : 'FAILED',
              backupState === 'UNKNOWN' ? 'UNKNOWN_OUTCOME' : safeProviderFailureReason(backupError), backupState,
              undefined, backupFailure.usage);
            return;
          } finally { backupDeadline.close(); }
        } else {
          await this.settleReadPhase(lease, phase, state, failure.usage);
          if (state === 'UNKNOWN') await this.finish(lease, 'UNKNOWN', 'UNKNOWN_OUTCOME', 'UNKNOWN', undefined, failure.usage);
          else await this.finish(lease, 'FAILED', safeProviderFailureReason(error), state, undefined, failure.usage);
          return;
        }
      } finally { deadline.close(); }
      answerProviderMode = companionProviderMode(generated.dispatch.provider);
      generationCount += 1;
      if (!fallbackRecovered) await this.settleReadPhase(lease, phase, generated.dispatch.state, generated.usage);
      if (generated.dispatch.state === 'UNKNOWN') {
        await this.finish(lease, 'UNKNOWN', 'UNKNOWN_OUTCOME', 'UNKNOWN', undefined, generated.usage);
        return;
      }
      if (generated.dispatch.state === 'NOT_SENT' && this.config.mode !== 'SCRIPTED') {
        await this.finish(lease, 'FAILED', 'UNAVAILABLE', 'NOT_SENT', undefined, generated.usage);
        return;
      }
      const parsedDecision = companionReadDecisionV1Schema.safeParse(generated.decision);
      if (!parsedDecision.success) {
        await this.finish(lease, 'FAILED', 'PROVIDER_RESPONSE_INVALID', generated.dispatch.state, undefined, generated.usage);
        return;
      }
        decision = parsedDecision.data;
        dispatchState = generated.dispatch.state;
        usage = generated.usage;
      }
      if (decision.kind === 'READ' && phase !== 'SYNTHESIZE' && !cachedSelectionReady) {
        // Merge only parallel public searches. Invalid reads stay in the decision and fail the normal capability checks below.
        let calls = decision.calls;
        const searchCalls0 = calls.filter((call) => call.name === 'search_public_roadmaps');
        if (searchCalls0.length > 1 && searchCalls0.length === calls.filter((call) => call.name.startsWith('search_')).length) {
          const merged = mergeParallelPublicSearchCalls(searchCalls0);
          if (merged) calls = [merged, ...calls.filter((call) => !call.name.startsWith('search_'))];
        }
        let pairCompleted = false;
        if (calls.length === 1 && calls[0]!.name === 'read_public_roadmap' && !blocked.has('read_public_roadmap')
          && hasObservedPublicPair(requestedRefs, observations, searches, readView)
          && this.readCallFitsBudget(calls[0]!, observations, searches, readView, [...details], contextRefs, selectedRefs, requestedRefs)) {
          const attemptedIds = new Set(details.filter((detail) => detail.capability === 'read_public_roadmap').map((detail) => detail.roadmapId));
          attemptedIds.add(calls[0]!.args.roadmapId);
          const missing = requestedRefs!.filter((ref) => !attemptedIds.has(ref.id));
          if (missing.length === 1) {
            const pairedDecision = companionReadDecisionV1Schema.parse({ kind: 'READ', calls: [...calls,
              { name: 'read_public_roadmap', args: { roadmapId: missing[0]!.id, limit: calls[0]!.args.limit } }] });
            if (pairedDecision.kind === 'READ') {
              decision = pairedDecision;
              pairCompleted = true;
            }
          }
        }
        if (!pairCompleted) decision = { ...decision, calls } as CompanionReadDecisionV1;
      }
      if (decision.kind === 'READ') {
        if (phase === 'SYNTHESIZE' || cachedSelectionReady || decision.calls.length > 2 || readCount + decision.calls.length > 8
          || publicOnly && decision.calls.some((call) => call.name === 'search_owned_roadmaps' || call.name === 'read_owned_roadmap')) {
          await this.finish(lease, 'FAILED', 'PROVIDER_RESPONSE_INVALID', dispatchState, undefined, usage);
          return;
        }
        const searchCalls = decision.calls.filter((call) => call.name.startsWith('search_'));
        if (searchCalls.length > 1 || searchCalls.length === 1 && searches.length > 0 && searchCalls[0]!.name !== searches[0]!.capability) {
          await this.finish(lease, 'FAILED', 'PROVIDER_RESPONSE_INVALID', dispatchState, undefined, usage);
          return;
        }
        const plannedDetails = [...details];
        let sourceStale = false;
        const observationCountBeforeCalls = observations.length;
        for (const call of decision.calls) {
          if (blocked.has(call.name) || !this.readCallFitsBudget(call, observations, searches, readView, plannedDetails, contextRefs, selectedRefs, requestedRefs)) {
            await this.finish(lease, 'FAILED', 'PROVIDER_RESPONSE_INVALID', dispatchState, undefined, usage);
            return;
          }
          if ((call.name === 'read_public_roadmap' || call.name === 'read_owned_roadmap') && 'roadmapId' in call.args
            && !plannedDetails.some((detail) => detail.capability === call.name && detail.roadmapId === call.args.roadmapId)) {
            const detailArgs = { ...(call.args as Record<string, unknown>) };
            delete detailArgs.roadmapId;
            delete detailArgs.cursor;
            plannedDetails.push({ capability: call.name, roadmapId: call.args.roadmapId, args: detailArgs });
          }
        }
        for (const call of decision.calls) {
          if ((call.name === 'read_public_roadmap' || call.name === 'read_owned_roadmap') && 'roadmapId' in call.args
            && !details.some((detail) => detail.capability === call.name && detail.roadmapId === call.args.roadmapId)) {
            const detailArgs = { ...(call.args as Record<string, unknown>) };
            delete detailArgs.roadmapId;
            delete detailArgs.cursor;
            details.push({ capability: call.name, roadmapId: call.args.roadmapId, args: detailArgs });
          }
          let page: unknown;
          const callId = randomUUID();
          const isOwnerRead = call.name === 'search_owned_roadmaps' || call.name === 'read_owned_roadmap';
          if (!await this.reserveCompositionToolForTurn(lease, callId, isOwnerRead)) {
            await this.finish(lease, 'FAILED', 'QUOTA_EXCEEDED', dispatchState, undefined, usage);
            return;
          }
          try {
            page = await (isOwnerRead ? this.invokeReadCall(actor, call, signal)
              : timeReadBoundary('PUBLIC_READ', () => this.invokeReadCall(actor, call, signal)));
          }
          catch {
            if (signal.aborted) throw signal.reason;
            page = { version: 1, status: 'UNAVAILABLE', safeReason: 'SOURCE_UNAVAILABLE', retryable: false };
          }
          const observation = this.parseReadObservation(call.name, call.args, page, callId);
          if (!observation) {
            await this.finish(lease, 'FAILED', 'SOURCE_UNAVAILABLE', dispatchState, undefined, usage);
            return;
          }
          if (call.name.startsWith('search_') && (observation.page.status === 'OK' || observation.page.status === 'NO_MATCH')
            && readView?.searchCapability === call.name) {
            const searchArgs = { ...(call.args as Record<string, unknown>) };
            delete searchArgs.cursor;
            const queryFingerprint = serviceBodyHash({ capability: call.name, args: searchArgs,
              sourceFingerprint: observation.page.provenance.revisionOrFingerprint });
            if (queryFingerprint !== readView.queryFingerprint) {
              observations = [observation];
              searches = [];
              details = [];
              readView = undefined;
              requestedRefs = undefined;
              contextRefs = [];
              selectedRefs = [];
              passages = [];
              citations = [];
              publicSnapshotFingerprint = undefined;
              await this.saveReadCheckpoint(lease, checkpointState());
              await this.finish(lease, 'FAILED', 'SOURCE_UNAVAILABLE', dispatchState, undefined, usage);
              return;
            }
          }
          observations.push(observation);
          readCount += 1;
          if (observation.page.status === 'OK' && (call.name === 'read_public_roadmap' || call.name === 'read_owned_roadmap')) {
            const ref = observation.page.provenance.entityRefs.find((entity) => entity.id === call.args.roadmapId
              && (call.name === 'read_owned_roadmap' ? entity.kind === 'MY_ROADMAP' : entity.kind === 'PUBLIC_ROADMAP' || entity.kind === 'SKILL_ROADMAP'));
            if (ref && !selectedRefs.some((existing) => JSON.stringify(existing) === JSON.stringify(ref))) selectedRefs.push(ref);
          }
          if (observation.page.status === 'STALE') {
            sourceStale = true;
            observations = [observation];
            searches = [];
            details = [];
            readView = undefined;
            requestedRefs = undefined;
            contextRefs = [];
            selectedRefs = [];
            passages = [];
            citations = [];
          }
          if (['UNAVAILABLE', 'DENIED', 'STALE'].includes(observation.page.status)) blocked.add(call.name);
          if (call.name.startsWith('search_')) {
            if (observation.page.status === 'UNAVAILABLE' || observation.page.status === 'DENIED' || observation.page.status === 'STALE') {
              blocked.add(call.name);
            } else {
              const searchArgs = { ...(call.args as Record<string, unknown>) };
              delete searchArgs.cursor;
              if (observation.page.status !== 'OK' && observation.page.status !== 'NO_MATCH') continue;
              publicSnapshotFingerprint = call.name === 'search_public_roadmaps'
                ? observation.page.provenance.revisionOrFingerprint : undefined;
              const sourceFingerprint = observation.page.provenance.revisionOrFingerprint;
              const queryFingerprint = serviceBodyHash({ capability: call.name, args: searchArgs, sourceFingerprint });
              const prior = searches.find((entry) => entry.capability === call.name);
              if (prior) { prior.queryFingerprint = queryFingerprint; prior.cursor = typeof call.args.cursor === 'string' ? call.args.cursor : undefined; }
              else searches.push({ capability: call.name as CompanionReadSearchState['capability'], args: searchArgs, queryFingerprint,
                ...(typeof call.args.cursor === 'string' ? { cursor: call.args.cursor } : {}) });
              const pageView = companionReadViewV1Schema.parse({ version: 1, searchCapability: call.name as 'search_public_roadmaps' | 'search_owned_roadmaps',
                queryFingerprint, candidates: observation.page.status === 'OK' ? observation.page.data : [],
                ...(observation.page.status === 'OK' && observation.page.nextCursor ? { nextCursor: observation.page.nextCursor } : {}),
                complete: observation.page.status === 'NO_MATCH' || observation.page.complete });
              readView = mergeReadViewCandidateLedger(readView, pageView, [...(requestedRefs ?? []), ...selectedRefs], text);
              const resolved = resolveRequestedReadRefs(text, readView);
              if (resolved.kind === 'RESOLVED') requestedRefs = resolved.refs;
              else if (resolved.kind === 'UNRESOLVED' && (!publicOnly || Boolean(seed?.readView))) requestedRefs = [];
            }
          }
          revision = await this.saveReadCheckpoint(lease, checkpointState());
          if (sourceStale) break;
        }
        const callObservations = observations.slice(observationCountBeforeCalls);
        if (callObservations.length === decision.calls.length
          && callObservations.every(({ page }) => page.status === 'UNAVAILABLE')) {
          await this.finish(lease, 'FAILED', 'SOURCE_UNAVAILABLE', dispatchState, undefined, usage);
          return;
        }
        let evidence: Awaited<ReturnType<CompanionService['prepareReadEvidence']>>;
        try {
          const loadEvidence = () => this.prepareReadEvidence(actor, text, observations, readView, details, signal, 8 - readCount, lease,
            { citations, passages, cachedSnapshotFingerprint: seed?.publicSnapshotFingerprint, currentSnapshotFingerprint: publicSnapshotFingerprint });
          evidence = await (publicOnly ? timeReadBoundary('PUBLIC_EVIDENCE', loadEvidence) : loadEvidence());
        }
        catch (error) {
          if (record(error) && error.code === 'QUOTA_EXCEEDED') {
            await this.finish(lease, 'FAILED', 'QUOTA_EXCEEDED', dispatchState, undefined, usage);
            return;
          }
          throw error;
        }
        if (!evidence) {
          await this.finish(lease, 'FAILED', 'SOURCE_UNAVAILABLE', dispatchState, undefined, usage);
          return;
        }
        if (readCount + evidence.readsUsed > 8) {
          await this.finish(lease, 'FAILED', 'SOURCE_UNAVAILABLE', dispatchState, undefined, usage);
          return;
        }
        readCount += evidence.readsUsed;
        contextRefs = evidence.contextRefs;
        passages = evidence.passages;
        citations = evidence.citations;
        const requestedOrder = new Map((requestedRefs?.length ? requestedRefs : selectedRefs).map((ref, index) => [`${ref.kind}:${ref.id}`, index]));
        const compareRefOrder = (left: CompanionContextRef, right: CompanionContextRef) =>
          (requestedOrder.get(roadmapContextKey(left) ?? '') ?? Number.MAX_SAFE_INTEGER)
            - (requestedOrder.get(roadmapContextKey(right) ?? '') ?? Number.MAX_SAFE_INTEGER);
        contextRefs = [...contextRefs].sort(compareRefOrder);
        passages = [...passages].sort((left, right) => left.target.kind !== 'CONTEXT' || right.target.kind !== 'CONTEXT' ? 0
          : compareRefOrder(left.target.ref, right.target.ref));
        citations = [...citations].sort((left, right) => compareRefOrder(left.ref, right.ref));
        revision = await this.saveReadCheckpoint(lease, checkpointState());
        const attemptedPublicRefs = new Set(details.filter((detail) => detail.capability === 'read_public_roadmap')
          .map((detail) => detail.roadmapId));
        if (requestedRefs?.length === 2 && requestedRefs.every((ref) => attemptedPublicRefs.has(ref.id))
          && !exactRequestedReadEvidenceAvailable(checkpointState())) {
          const answer = companionDraftAnswerSchema.parse({ groundingStatus: 'GENERAL',
            ...(legacyActionDecision ? { actionDecision: legacyActionDecision } : {}),
            blocks: [{ text: 'Chưa đủ thông tin để đối chiếu cả hai mục: NexEdu chưa cung cấp chi tiết đọc được cho cả hai lộ trình trong cùng một snapshot. Hãy thử lại hoặc nêu tên hay ID của từng mục.',
              evidence: 'GENERAL', citationRefs: [] }] });
          const bundle = companionKnowledgeBundleSchema.parse({ query: text, passages: [], relatedResources: [], retrievalReason: 'NO_MATCH' });
          await this.finish(lease, 'COMPLETED', undefined, dispatchState, answer, usage, bundle, false, undefined, undefined,
            'CATALOG_LOOKUP', undefined, checkpointState(), answerProviderMode);
          return;
        }
        phase = phase === 'DECIDE' ? 'REFINE' : 'SYNTHESIZE';
        continue;
      }
      if (decision.kind === 'CLARIFY') {
        if (exactRequestedReadEvidenceAvailable(checkpointState())) {
          await this.finish(lease, 'FAILED', 'PROVIDER_RESPONSE_INVALID', dispatchState, undefined, usage);
          return;
        }
        const eligibleRefs = new Set(this.displayedReadRefs(observations, readView, contextRefs, selectedRefs).map((ref) => JSON.stringify(ref)));
        if (decision.candidateRefs.some((ref) => !eligibleRefs.has(JSON.stringify(ref)))) {
          await this.finish(lease, 'FAILED', 'PROVIDER_RESPONSE_INVALID', dispatchState, undefined, usage);
          return;
        }
        const answer = companionDraftAnswerSchema.parse({ groundingStatus: 'GENERAL',
          ...(legacyActionDecision ? { actionDecision: legacyActionDecision } : {}),
          blocks: [{ text: decision.message, evidence: 'GENERAL', citationRefs: [] }] });
        const bundle = companionKnowledgeBundleSchema.parse({ query: text, passages: [], relatedResources: [], retrievalReason: 'NO_MATCH' });
        await this.finish(lease, 'COMPLETED', undefined, dispatchState, answer, usage, bundle,
          false, undefined, undefined, undefined, undefined, checkpointState(), answerProviderMode);
        return;
      }
      if (decision.kind === 'STOP') {
        if (exactRequestedReadEvidenceAvailable(checkpointState())) {
          await this.finish(lease, 'FAILED', 'PROVIDER_RESPONSE_INVALID', dispatchState, undefined, usage);
          return;
        }
        const safeText = decision.reason === 'UNAVAILABLE' ? 'Không thể truy cập dữ liệu lúc này. Vui lòng thử lại sau.'
          : decision.reason === 'POLICY_DENIED' ? 'Bạn không có quyền xem dữ liệu này.'
            : 'Chưa đủ thông tin để xác nhận. Bạn có thể nêu rõ Roadmap hoặc mục học cần xem.';
        const answer = companionDraftAnswerSchema.parse({ groundingStatus: 'GENERAL',
          ...(legacyActionDecision ? { actionDecision: legacyActionDecision } : {}),
          blocks: [{ text: safeText, evidence: 'GENERAL', citationRefs: [] }] });
        const bundle = companionKnowledgeBundleSchema.parse({ query: text, passages: [], relatedResources: [], retrievalReason: 'NO_MATCH' });
        await this.finish(lease, 'COMPLETED', undefined, dispatchState, answer, usage, bundle,
          false, undefined, undefined, undefined, undefined, checkpointState(), answerProviderMode);
        return;
      }
      await this.finishReadAnswer(lease, text, decision, dispatchState, usage ?? { inputTokens: 0, outputTokens: 0 },
        checkpointState(), citations, signal, legacyActionDecision, answerProviderMode);
      return;
    }
    if (exactRequestedReadEvidenceAvailable(checkpointState())) {
      await this.finish(lease, 'FAILED', 'PROVIDER_RESPONSE_INVALID', 'SENT');
      return;
    }
    const answer = companionDraftAnswerSchema.parse({ groundingStatus: 'GENERAL',
      blocks: [{ text: 'Chưa đủ thông tin để xác nhận. Bạn có thể nêu rõ Roadmap hoặc mục học cần xem.', evidence: 'GENERAL', citationRefs: [] }] });
    const bundle = companionKnowledgeBundleSchema.parse({ query: text, passages: [], relatedResources: [], retrievalReason: 'NO_MATCH' });
    await this.finish(lease, 'COMPLETED', undefined, 'SENT', answer, undefined, bundle, false, undefined, undefined,
      undefined, undefined, checkpointState());
  }

  private async invokeReadCall(actor: TaskActor, call: CompanionReadCall,
    signal: AbortSignal): Promise<unknown> {
    const args = call.args as Record<string, unknown>;
    if (call.name === 'search_public_roadmaps') return this.publicPageReader(agentPublicRoadmapReadArgsV1Schema.parse(args), signal);
    if (call.name === 'read_public_roadmap') {
      const { roadmapId, ...query } = args;
      return this.publicDetailReader(String(roadmapId), agentRoadmapDetailArgsV1Schema.parse(query), signal);
    }
    if (!this.contexts) throw operatorError('SOURCE_UNAVAILABLE', 503);
    if (call.name === 'search_owned_roadmaps') return this.contexts.queryUserRoadmaps(actor, signal, agentOwnedRoadmapReadArgsV1Schema.parse(args));
    const { roadmapId, ...query } = args;
    return this.contexts.getUserRoadmapDetail(actor, String(roadmapId), signal, agentRoadmapDetailArgsV1Schema.parse(query));
  }

  private parseReadObservation(name: string, args: unknown, raw: unknown, callId: string = randomUUID()): AgentReadObservationV1 | undefined {
    const entitySchema = name.startsWith('search_') ? agentRoadmapReadSummaryV1Schema
      : name === 'read_public_roadmap' ? agentPublicRoadmapDetailEntryV1Schema : agentOwnedRoadmapDetailEntryV1Schema;
    const parsed = agentReadPageV1Schema(entitySchema).safeParse(raw);
    if (!parsed.success) return undefined;
    const page = parsed.data;
    if (page.status === 'OK' || page.status === 'NO_MATCH') {
      const expectedOwner = name.includes('owned') ? 'LEARNING' : 'COURSE';
      const expectedDisposition = name.includes('owned') ? 'OWNER_SCOPED_READ' : 'GENERAL';
      if (page.provenance.owner !== expectedOwner || page.provenance.exportDisposition !== expectedDisposition) return undefined;
      if (name === 'read_public_roadmap' || name === 'read_owned_roadmap') {
        const rootRefs = page.provenance.entityRefs.filter((ref) => ref.kind !== 'ITEM');
        if (page.status === 'NO_MATCH' && rootRefs.length === 0) return agentReadObservationV1Schema.parse({
          callId, capability: name, version: 1, argsHash: serviceBodyHash(args), page });
        if (!record(args) || rootRefs.length !== 1 || rootRefs[0]!.id !== args.roadmapId
          || (name === 'read_owned_roadmap' ? rootRefs[0]!.kind !== 'MY_ROADMAP'
            : rootRefs[0]!.kind !== 'PUBLIC_ROADMAP' && rootRefs[0]!.kind !== 'SKILL_ROADMAP')) return undefined;
      }
    }
    return agentReadObservationV1Schema.parse({ callId, capability: name, version: 1,
      argsHash: serviceBodyHash(args), page });
  }

  private readCallFitsBudget(call: CompanionReadCall,
    observations: AgentReadObservationV1[], searches: CompanionReadSearchState[], readView?: CompanionReadViewV1,
    details: CompanionReadDetailState[] = [], contextRefs: CompanionContextRef[] = [],
    selectedRefs: AgentRoadmapEntityRefV1[] = [], requestedRefs?: AgentRoadmapEntityRefV1[]): boolean {
    if (observations.length >= 8) return false;
    if (call.name.startsWith('search_')) {
      const previous = searches.find((entry) => entry.capability === call.name);
      if (!previous) return searches.length === 0 && !('cursor' in call.args && call.args.cursor !== undefined);
      const page = [...observations].reverse().find((entry) => entry.capability === call.name)?.page;
      if (page?.status !== 'OK' || !page.nextCursor || page.nextCursor !== call.args.cursor) return false;
      const args = { ...(call.args as Record<string, unknown>) };
      delete args.cursor;
      return serviceBodyHash(args) === serviceBodyHash(previous.args);
    }
    if (call.name !== 'read_public_roadmap' && call.name !== 'read_owned_roadmap') return false;
    const roadmapId = call.args.roadmapId;
    const candidate = readView?.candidates.find((item) => item.id === roadmapId);
    const ref = candidate
      ? candidate.type === 'MY_ROADMAP' ? { kind: 'MY_ROADMAP', id: roadmapId }
        : { kind: candidate.kind === 'SKILL_BASED' ? 'SKILL_ROADMAP' : 'PUBLIC_ROADMAP', id: roadmapId }
      : this.displayedReadRefs(observations, readView, contextRefs, selectedRefs).find((displayed) => displayed.id === roadmapId
        && (call.name === 'read_owned_roadmap' ? displayed.kind === 'MY_ROADMAP'
          : displayed.kind === 'PUBLIC_ROADMAP' || displayed.kind === 'SKILL_ROADMAP'));
    if (!ref || requestedRefs === undefined && selectedRefs.length > 0
      && !selectedRefs.some((selected) => JSON.stringify(selected) === JSON.stringify(ref))) return false;
    if (requestedRefs !== undefined && !requestedRefs.some((requested) => JSON.stringify(requested) === JSON.stringify(ref))) return false;
    if (call.name === 'read_owned_roadmap' && ref.kind !== 'MY_ROADMAP') return false;
    if (call.name === 'read_public_roadmap' && ref.kind !== 'PUBLIC_ROADMAP' && ref.kind !== 'SKILL_ROADMAP') return false;
    const eligible = this.displayedReadRefs(observations, readView, contextRefs, selectedRefs)
      .some((displayed) => JSON.stringify(displayed) === JSON.stringify(ref));
    if (!eligible) return false;
    const previous = details.find((entry) => entry.capability === call.name && entry.roadmapId === roadmapId);
    const detailTargets = new Set(details.map((entry) => `${entry.capability}:${entry.roadmapId}`));
    if (!previous && detailTargets.size >= 2) return false;
    const latest = [...observations].reverse().find((entry) => entry.capability === call.name
      && entry.page.status === 'OK' && entry.page.provenance.entityRefs.some((item) => item.id === roadmapId))?.page;
    if (!previous) return !('cursor' in call.args && call.args.cursor !== undefined);
    if (latest?.status !== 'OK' || !latest.nextCursor || latest.nextCursor !== call.args.cursor) return false;
    const args = { ...(call.args as Record<string, unknown>) };
    delete args.roadmapId;
    delete args.cursor;
    return serviceBodyHash(args) === serviceBodyHash(previous.args)
      && !observations.some((entry) => entry.capability === call.name && entry.argsHash === serviceBodyHash(call.args));
  }

  private displayedReadRefs(observations: AgentReadObservationV1[], readView?: CompanionReadViewV1,
    contextRefs: CompanionContextRef[] = [], selectedRefs: AgentRoadmapEntityRefV1[] = []): AgentRoadmapEntityRefV1[] {
    const refs = [ ...(readView?.candidates.map((candidate) => ({
      kind: candidate.type === 'MY_ROADMAP' ? 'MY_ROADMAP' : candidate.kind === 'SKILL_BASED' ? 'SKILL_ROADMAP' : 'PUBLIC_ROADMAP',
      id: candidate.id,
    } as AgentRoadmapEntityRefV1)) ?? []),
      ...observations.flatMap(({ capability, page }) => capability.startsWith('read_') && (page.status === 'OK' || page.status === 'NO_MATCH')
        ? page.provenance.entityRefs : []),
      ...contextRefs.flatMap((ref): AgentRoadmapEntityRefV1[] => ref.kind === 'MY_ROADMAP' || ref.kind === 'PUBLIC_ROADMAP' || ref.kind === 'SKILL_ROADMAP'
        ? [{ kind: ref.kind, id: ref.id }] : []),
      ...selectedRefs ];
    return refs.filter((ref, index) => refs.findIndex((candidate) => JSON.stringify(candidate) === JSON.stringify(ref)) === index).slice(0, 20);
  }

  private async saveReadCheckpoint(lease: CompanionLease, state: CompanionReadStoredState): Promise<number> {
    return this.prisma.$transaction(async (tx) => {
      await operatorAdmissionLock(tx);
      const target = await this.lockCompositionTarget(tx, lease);
      const turn = target.followup;
      const composition = target.composition;
      const updatedComposition = composition ? updateCompositionStep(composition, 'read', { state: 'RUNNING',
        observationRefs: state.observations.map((observation) => observation.callId).slice(-20),
        selectedRefs: (state.selectedRefs ?? []).slice(0, 2) }) : undefined;
      if (target.linked && updatedComposition) await this.persistCompositionTarget(tx, lease, target, updatedComposition);
      const updated = await tx.learningCompanionTurn.updateMany({ where: { id: turn.id, writerGeneration: lease.writerGeneration,
        leaseToken: lease.leaseToken, workerSlot: lease.workerSlot, status: 'RUNNING' }, data: {
        result: operatorJson({ readCheckpoint: state, ...(!target.linked && updatedComposition ? { composition: updatedComposition } : {}) }),
        revision: { increment: 1 },
      } });
      if (!updated.count) throw operatorError('STALE_TASK');
      return turn.revision + (target.linked && updatedComposition ? 2 : 1);
    }, { timeout: 15_000 });
  }

  private async settleReadPhase(lease: CompanionLease, phase: CompanionProviderPhase, state: CompanionDispatchState,
    usage?: OperatorUsage): Promise<void> {
    const requestId = deriveCompanionReadRequestId(lease.ownerId, lease.turnId, phase);
    let projection: Awaited<ReturnType<NonNullable<CompanionAnswerGenerator['getUsageProjection']>>> | undefined;
    if (this.provider.getUsageProjection) {
      try { projection = await this.provider.getUsageProjection(requestId); } catch { /* The local journal keeps the conservative dispatch state. */ }
    }
    await this.prisma.$transaction(async (tx) => {
      await operatorAdmissionLock(tx);
      const target = await this.lockCompositionTarget(tx, lease);
      const turn = target.followup;
      const storedComp = target.composition;
      let updatedComp = storedComp ? recordCompositionGeneration(storedComp, requestId,
        projection?.generateDispatchState ?? state) : undefined;
      if (updatedComp && projection?.physicalPhases) updatedComp = reconcileCompositionProviderPhases(updatedComp, projection.physicalPhases);
      if (target.linked && updatedComp) await this.persistCompositionTarget(tx, lease, target, updatedComp);
      const compositionData = updatedComp && !target.linked ? { result: operatorJson({ ...(record(turn.result) ? turn.result : {}), composition: updatedComp }),
        revision: { increment: 1 } } : {};
      const journal = parseBudgetJournal(turn.usageJournal);
      if (!journal || !('version' in journal) || journal.activePhase !== phase) throw operatorError('INTEGRITY_FAILURE');
      const actualState = projection ? companionReadRequestCertainty(projection) : state;
      const requests = journal.requests.map((request) => request.phase !== phase ? request : {
        ...request, dispatchCertainty: actualState,
        ...(projection ? { attemptIds: projection.attemptIds.slice(0, 8), reservedUsdMicros: projection.reservedUsdMicros,
          actualUsdMicros: projection.actualUsdMicros } : {}),
        ...(usage ? { inputTokens: usage.inputTokens, outputTokens: usage.outputTokens } : {}),
      });
      const next = { ...journal, phase: journalDispatchState({ ...journal, requests }), requests,
        totals: readJournalTotals(requests) };
      const updated = await tx.learningCompanionTurn.updateMany({ where: { id: turn.id, writerGeneration: lease.writerGeneration,
        leaseToken: lease.leaseToken, workerSlot: lease.workerSlot, status: 'RUNNING' }, data: {
        ...compositionData,
        usageJournal: operatorJson(next), dispatchState: journalDispatchState(next),
      } });
      if (!updated.count) throw operatorError('STALE_TASK');
    }, { timeout: 15_000 });
  }

  private async prepareReadEvidence(actor: TaskActor, query: string, observations: AgentReadObservationV1[],
    readView: CompanionReadViewV1 | undefined, details: CompanionReadDetailState[], signal: AbortSignal, remainingReads = 8 - observations.length,
    lease?: CompanionLease, cache?: { citations: CompanionContextCitation[]; passages: CompanionKnowledgePassage[];
      cachedSnapshotFingerprint?: string | number; currentSnapshotFingerprint?: string | number }): Promise<{ contextRefs: CompanionContextRef[];
      passages: CompanionKnowledgePassage[]; citations: CompanionContextCitation[]; readsUsed: number } | undefined> {
    if (!publicDetailsMatchSearchFingerprint(observations, readView)) return undefined;
    const detailRefs = details.flatMap((detail) => {
      const succeeded = [...observations].reverse().some(({ capability, page }) => capability === detail.capability
        && page.status === 'OK' && page.provenance.entityRefs.some((ref) => ref.id === detail.roadmapId));
      if (!succeeded) return [];
      const candidate = readView?.candidates.find((item) => item.id === detail.roadmapId);
      if (candidate) return [{ kind: candidate.type === 'MY_ROADMAP' ? 'MY_ROADMAP'
        : candidate.kind === 'SKILL_BASED' ? 'SKILL_ROADMAP' : 'PUBLIC_ROADMAP', id: candidate.id } as AgentRoadmapEntityRefV1];
      return observations.flatMap(({ capability, page }) => capability === detail.capability && (page.status === 'OK' || page.status === 'NO_MATCH')
        ? page.provenance.entityRefs.filter((ref) => ref.id === detail.roadmapId) : []);
    });
    const refs = detailRefs
      .filter((ref, index, all) => all.findIndex((candidate) => JSON.stringify(candidate) === JSON.stringify(ref)) === index)
      .slice(0, 2);
    const contextRefs = refs.flatMap((ref): CompanionContextRef[] => ref.kind === 'MY_ROADMAP'
      ? [{ kind: 'MY_ROADMAP', id: ref.id }]
      : ref.kind === 'PUBLIC_ROADMAP' || ref.kind === 'SKILL_ROADMAP' ? [{ kind: ref.kind, id: ref.id }] : []);
    if (!contextRefs.length) return { contextRefs, passages: [], citations: [], readsUsed: 0 };
    const validPublicCache = cache?.currentSnapshotFingerprint !== undefined
      && cache.cachedSnapshotFingerprint === cache.currentSnapshotFingerprint;
    const cachedByRef = new Map<string, { citation: CompanionContextCitation; passage: CompanionKnowledgePassage }>();
    if (validPublicCache) for (const ref of contextRefs) {
      if (ref.kind !== 'PUBLIC_ROADMAP' && ref.kind !== 'SKILL_ROADMAP') continue;
      const key = contextRefKey(ref);
      const citation = cache!.citations.find((entry) => contextRefKey(entry.ref) === key);
      const passage = cache!.passages.find((entry) => entry.target.kind === 'CONTEXT' && contextRefKey(entry.target.ref) === key
        && entry.target.fingerprint === citation?.fingerprint && entry.access === 'PUBLIC' && entry.providerUseEligible);
      if (citation && passage) cachedByRef.set(key, { citation, passage });
    }
    const missingRefs = contextRefs.filter((ref) => !cachedByRef.has(contextRefKey(ref)));
    const readsUsed = missingRefs.length ? 1 + missingRefs.filter((ref) => ref.kind === 'MY_ROADMAP').length
      + (missingRefs.some((ref) => ref.kind === 'PUBLIC_ROADMAP' || ref.kind === 'SKILL_ROADMAP') ? 1 : 0) : 0;
    if (readsUsed > remainingReads) return undefined;
    if (lease) for (let index = 0; index < readsUsed; index++) {
      if (!await this.reserveCompositionReadForTurn(lease, randomUUID())) throw operatorError('QUOTA_EXCEEDED', 429);
    }
    const emptyBundle = companionKnowledgeBundleSchema.parse({ query, passages: [], relatedResources: [], retrievalReason: 'NO_MATCH' });
    let freshCitations: CompanionContextCitation[];
    try { freshCitations = missingRefs.length
      ? await this.currentContextCitations(actor, missingRefs, emptyBundle, signal, undefined, true, true) : []; }
    catch { return undefined; }
    if (freshCitations.length !== missingRefs.length) return undefined;
    const citations = contextRefs.flatMap((ref) => {
      const cached = cachedByRef.get(contextRefKey(ref));
      const fresh = freshCitations.find((candidate) => contextRefKey(candidate.ref) === contextRefKey(ref));
      return cached ? [cached.citation] : fresh ? [fresh] : [];
    });
    if (citations.length !== contextRefs.length) return undefined;
    const passages: CompanionKnowledgePassage[] = contextRefs.map((ref) => {
      const citation = citations.find((candidate) => contextRefKey(candidate.ref) === contextRefKey(ref));
      if (!citation) throw operatorError('SOURCE_UNAVAILABLE', 503);
      const cached = cachedByRef.get(contextRefKey(ref));
      if (cached) return cached.passage;
      const refId = 'id' in ref ? ref.id : undefined;
      const placementToItem = new Map<string, string>();
      for (const { capability, page } of observations) {
        if (capability.startsWith('read_') && page.status === 'OK'
          && page.provenance.entityRefs.some((item) => item.kind !== 'ITEM' && 'id' in item && item.id === refId)) {
          for (const row of page.data as any[]) {
            if (typeof row.placementId === 'string' && typeof row.itemRef?.id === 'string') {
              placementToItem.set(row.placementId, row.itemRef.id);
            }
          }
        }
      }
      const details = observations.flatMap(({ capability, page }) => {
        if (page.status !== 'OK' || !page.provenance.entityRefs.some((item) => item.kind !== 'ITEM' && 'id' in item && item.id === refId)) return [];
        const rows: any[] = page.data;
        const selected = capability.startsWith('search_') ? rows.filter((row) => row.id === refId) : rows;
        return selected.map((row) => {
          if (typeof row.itemTitle === 'string') {
            const relationText = Array.isArray(row.relations) ? row.relations.map((edge: any) =>
              `${edge.type} (${placementToItem.get(edge.fromPlacementId) ?? edge.fromPlacementId} → ${placementToItem.get(edge.toPlacementId) ?? edge.toPlacementId})`).join('; ') : '';
            const exampleText = Array.isArray(row.itemExamples) && row.itemExamples.length
              ? `; ví dụ: ${row.itemExamples.map((ex: any) => `${ex.title}${ex.explanation ? ` (${ex.explanation})` : ''}`).join(' | ')}`
              : '';
            const itemIdTag = typeof row.itemRef?.id === 'string' ? ` [${row.itemRef.id}]` : '';
            return `${row.group?.title ?? 'Giai đoạn'}: ${row.itemTitle}${itemIdTag}${row.itemSummary ? ` — ${row.itemSummary}` : ''}${relationText ? `; quan hệ: ${relationText}` : ''}${exampleText}`;
          }
          if (typeof row.title === 'string') {
            const parts = [
              `${row.title} (${row.id ?? refId})`,
              row.kind ? `loại: ${row.kind}` : '',
              row.status ? `trạng thái: ${row.status}` : '',
              row.matchedItems?.length ? `mục khớp: ${row.matchedItems.map((item: any) => `${item.title} [${item.itemRef?.id ?? ''}]`).join(', ')}` : '',
              row.roadmapScope?.inScope?.length ? `phạm vi: ${row.roadmapScope.inScope.join('; ')}` : '',
              row.roadmapScope?.outOfScope?.length ? `ngoài phạm vi: ${row.roadmapScope.outOfScope.join('; ')}` : '',
              row.roadmapScope?.entryAssumptions?.length ? `yêu cầu đầu vào: ${row.roadmapScope.entryAssumptions.join('; ')}` : '',
              row.links?.length ? `liên kết lộ trình: ${row.links.map((link: any) => `${link.type} → ${link.targetRoadmapId}${link.label ? ` (${link.label})` : ''}`).join('; ')}` : '',
            ].filter(Boolean);
            return parts.join('; ');
          }
          return '';
        }).filter(Boolean);
      });
      const partial = observations.some(({ page }) => page.status === 'OK' && page.complete === false)
        ? 'Kết quả chỉ bao gồm một phần dữ liệu.' : '';
      const passageText = truncateCompanionText([`Lộ trình ${citation.source.title}.`, ...details, partial].filter(Boolean).join('\n'),
        { maxCodePoints: COMPANION_BOUNDS.textChars, maxBytes: COMPANION_BOUNDS.requestBytes, graphemeAware: true });
      return { refId: randomUUID(), target: { kind: 'CONTEXT', ref, fingerprint: citation.fingerprint }, locator: 'roadmap.read',
        text: passageText, contentHash: serviceBodyHash({ text: passageText }), retrievedAt: new Date().toISOString(),
        access: 'PUBLIC', providerUseEligible: true };
    });
    return { contextRefs, passages, citations, readsUsed };
  }

  private async finishReadAnswer(lease: CompanionLease, text: string,
    decision: Extract<CompanionReadDecisionV1, { kind: 'ANSWER' }>, dispatchState: CompanionDispatchState, usage: OperatorUsage,
    state: CompanionReadStoredState, citations: CompanionContextCitation[], signal: AbortSignal,
    legacyActionDecision?: CompanionActionDecision, answerProviderMode?: string): Promise<void> {
    if (state.requestedRefs !== undefined
      && (state.requestedRefs.length === 0 || !exactRequestedReadEvidenceAvailable(state))) {
      await this.finish(lease, 'FAILED', 'PROVIDER_RESPONSE_INVALID', dispatchState, undefined, usage);
      return;
    }
    const contextRefs = state.contextRefs ?? [];
    if (state.observations.some(({ page }) => page.status === 'NO_MATCH') && !contextRefs.length) {
      const answer = companionDraftAnswerSchema.parse({ groundingStatus: 'GENERAL',
        ...(legacyActionDecision ? { actionDecision: legacyActionDecision } : {}),
        blocks: [{ text: 'Không tìm thấy kết quả phù hợp trong dữ liệu hiện có.', evidence: 'GENERAL', citationRefs: [] }] });
      const bundle = companionKnowledgeBundleSchema.parse({ query: text, passages: [], relatedResources: [], retrievalReason: 'NO_MATCH' });
      await this.finish(lease, 'COMPLETED', undefined, dispatchState, answer, usage, bundle, false, undefined, undefined,
        'CATALOG_LOOKUP', undefined, state, answerProviderMode);
      return;
    }
    const passages = state.passages ?? [];
    if (!contextRefs.length || !passages.length || !citations.length) {
      await this.finish(lease, 'FAILED', 'SOURCE_UNAVAILABLE', dispatchState, undefined, usage);
      return;
    }
    const bundle = companionKnowledgeBundleSchema.parse({ query: text, passages, relatedResources: [], retrievalReason: 'MATCH' });
    if (!hasValidCompanionAnswerReferences(decision.answer, { query: text, passages, relatedResources: [], retrievalReason: 'MATCH' })) {
      await this.finish(lease, 'FAILED', 'PROVIDER_RESPONSE_INVALID', dispatchState, undefined, usage);
      return;
    }
    const modelNarrative = groundedReadNarrative(decision.answer, state);
    if (state.requestedRefs?.length && !modelNarrative) {
      await this.finish(lease, 'FAILED', 'PROVIDER_RESPONSE_INVALID', dispatchState, undefined, usage);
      return;
    }
    const blocks = passages.map((passage) => ({ text: passage.text, evidence: 'GROUNDED' as const, citationRefs: [passage.refId] }));
    const compareRows = contextRefs.map((ref) => ({ ref, rows: state.observations.flatMap(({ capability, page }) =>
      (capability === 'read_public_roadmap' || capability === 'read_owned_roadmap') && page.status === 'OK'
        && page.provenance.entityRefs.some((entity) => entity.id === ('id' in ref ? ref.id : undefined))
        ? page.data as Array<{ itemRef: { id: string }; itemTitle: string }> : []) }));
    const itemPairResolution = resolveRequestedItemPair(text, state.requestedRefs, state.readView);
    let verifiedItemPair = false;
    if (itemPairResolution.kind !== 'NOT_REQUESTED') {
      const pairPassageRefs = passages.flatMap((passage) => {
        const target = passage.target;
        return target.kind === 'CONTEXT' && state.requestedRefs?.some((ref) => roadmapContextKey(ref) === roadmapContextKey(target.ref))
          ? [passage.refId] : [];
      });
      const pair = itemPairResolution.kind === 'RESOLVED' ? itemPairResolution.pair : undefined;
      type PublicPairItemEvidence = { item: RequestedItemPair['items'][number];
        candidate: Extract<CompanionReadViewV1['candidates'][number], { type: 'PUBLIC_ROADMAP' }>;
        prerequisites: string[]; unresolvedPrerequisiteEndpoints: number; complete: boolean };
      const observedItems: Array<PublicPairItemEvidence | undefined> | undefined = pair ? pair.items.map((item) => {
        const observation = state.observations.find(({ capability, page }) => capability === 'read_public_roadmap' && page.status === 'OK'
          && page.provenance.entityRefs.some((ref) => ref.kind === item.ref.kind && ref.id === item.ref.id));
        if (!observation || observation.page.status !== 'OK') return undefined;
        const rows: any[] = observation.page.data;
        const targetRows = rows.filter((row) => row.itemRef?.id === item.itemId);
        if (targetRows.length !== 1) return undefined;
        const target = targetRows[0]!;
        const prerequisiteRelations = (Array.isArray(target.relations) ? target.relations : [])
          .filter((relation: any) => relation.type === 'PREREQUISITE' && relation.toPlacementId === target.placementId);
        const prerequisites = prerequisiteRelations.flatMap((relation: any) => {
            const prerequisite = rows.find((row) => row.placementId === relation.fromPlacementId);
            return prerequisite?.itemRef?.id && prerequisite?.itemTitle
              ? [`${prerequisite.itemTitle} [${prerequisite.itemRef.id}]`] : [];
          });
        const candidate = state.readView?.candidates.find((entry) => entry.id === item.ref.id && entry.type === 'PUBLIC_ROADMAP');
        return candidate?.type === 'PUBLIC_ROADMAP' ? { item, candidate, prerequisites,
          unresolvedPrerequisiteEndpoints: prerequisiteRelations.length - prerequisites.length,
          complete: observation.page.complete && observation.page.omissions.length === 0 } : undefined;
      }) : undefined;
      if (pair && observedItems?.length === 2 && observedItems.every(Boolean) && pairPassageRefs.length === 2) {
        verifiedItemPair = true;
        const left = observedItems[0]!;
        const right = observedItems[1]!;
        const label = (values: string[] | undefined) => values?.length ? values.slice(0, 3).map((value) =>
          truncateCompanionText(value, { maxCodePoints: 100, maxBytes: 400, graphemeAware: true })).join('; ')
          + (values.length > 3 ? ` (+${values.length - 3} mục nữa)` : '') : 'chưa có dữ liệu được trả về';
        const prerequisites = (entry: NonNullable<typeof left>) => entry.unresolvedPrerequisiteEndpoints > 0
          ? `${entry.prerequisites.length ? `${entry.prerequisites.join('; ')}; ` : ''}${entry.unresolvedPrerequisiteEndpoints} quan hệ PREREQUISITE thiếu Item nguồn trong phần đã đọc`
          : entry.prerequisites.length ? entry.prerequisites.join('; ') : entry.complete
            ? 'không thấy quan hệ PREREQUISITE trong phần đã đọc' : 'dữ liệu chưa đầy đủ để kết luận về tiên quyết';
        const scopeValues = (entry: PublicPairItemEvidence, key: 'inScope' | 'outOfScope'): string[] | undefined =>
          entry.candidate.roadmapScope?.[key];
        const normalizedLeftIn = new Set((scopeValues(left, 'inScope') ?? []).map(normalizedItemPhrase));
        const normalizedRightIn = new Set((scopeValues(right, 'inScope') ?? []).map(normalizedItemPhrase));
        const sharedScope = (scopeValues(left, 'inScope') ?? []).filter((value) => normalizedRightIn.has(normalizedItemPhrase(value)));
        const leftOutRightIn = (scopeValues(left, 'outOfScope') ?? []).filter((value) => normalizedRightIn.has(normalizedItemPhrase(value)));
        const rightOutLeftIn = (scopeValues(right, 'outOfScope') ?? []).filter((value) => normalizedLeftIn.has(normalizedItemPhrase(value)));
        const exactScopeConflicts = [...leftOutRightIn.map((value) => `${left.candidate.title} ngoài phạm vi / ${right.candidate.title} trong phạm vi: ${value}`),
          ...rightOutLeftIn.map((value) => `${right.candidate.title} ngoài phạm vi / ${left.candidate.title} trong phạm vi: ${value}`)];
        const matchedBy = (value: RequestedItemPair['items'][number]['matchedBy']) => value === 'ID' ? 'ID Item' : 'tên hiển thị';
        const itemComparisonText = `Đối chiếu hai mục được nêu: ${left.item.itemTitle} [${left.item.itemId}] trong ${left.candidate.title} (${left.item.ref.id}) `
          + `và ${right.item.itemTitle} [${right.item.itemId}] trong ${right.candidate.title} (${right.item.ref.id}). `
          + `Tiên quyết theo quan hệ đã đọc: ${left.item.itemTitle} — ${prerequisites(left)}; ${right.item.itemTitle} — ${prerequisites(right)}. `
          + `Phạm vi ${left.candidate.title}: trong phạm vi [${label(scopeValues(left, 'inScope'))}], ngoài phạm vi [${label(scopeValues(left, 'outOfScope'))}]; `
          + `${right.candidate.title}: trong phạm vi [${label(scopeValues(right, 'inScope'))}], ngoài phạm vi [${label(scopeValues(right, 'outOfScope'))}]. `
          + `Giao thoa nhãn trong phạm vi: ${label(sharedScope)}. Đối nghịch chính xác giữa ngoài/trong phạm vi: ${label(exactScopeConflicts)}. `
          + `Ghép theo dữ liệu tìm kiếm quan sát được (${matchedBy(left.item.matchedBy)}, ${matchedBy(right.item.matchedBy)}); hai chi tiết cùng snapshot.`;
        blocks.push({ text: truncateCompanionText(itemComparisonText, { maxCodePoints: COMPANION_BOUNDS.textChars,
          maxBytes: COMPANION_BOUNDS.requestBytes, graphemeAware: true }), evidence: 'GROUNDED', citationRefs: pairPassageRefs });
      } else {
        blocks.push({ text: 'Chưa thể xác định duy nhất và kiểm chứng cả hai mục theo ID hoặc tên hiển thị trong dữ liệu công khai đã đọc. Hãy gửi một Item ID hoặc tên hiển thị cho từng Skill để đối chiếu chính xác.',
          evidence: 'GROUNDED', citationRefs: pairPassageRefs });
      }
    } else if (compareRows.length === 2) {
      const left = new Map(compareRows[0]!.rows.map((item) => [item.itemRef.id, item.itemTitle]));
      const right = new Map(compareRows[1]!.rows.map((item) => [item.itemRef.id, item.itemTitle]));
      const shared = [...left.keys()].filter((id) => right.has(id)).sort();
      const leftOnly = [...left.keys()].filter((id) => !right.has(id)).sort();
      const rightOnly = [...right.keys()].filter((id) => !left.has(id)).sort();
      const label = (ids: string[], source: Map<string, string>) => ids.length ? ids.map((id) => source.get(id) ?? id).join(', ') : 'không có mục nào trong phần dữ liệu đã đọc';
      blocks.push({ text: `Trong phần dữ liệu đã đọc, hai lộ trình cùng có: ${label(shared, left)}. `
        + `${compareRows[0]!.ref.kind === 'MY_ROADMAP' ? 'My Roadmap thứ nhất' : 'Lộ trình thứ nhất'} có thêm: ${label(leftOnly, left)}. `
        + `${compareRows[1]!.ref.kind === 'MY_ROADMAP' ? 'My Roadmap thứ hai' : 'Lộ trình thứ hai'} có thêm: ${label(rightOnly, right)}.`,
      evidence: 'GROUNDED', citationRefs: passages.map((passage) => passage.refId) });
    }
    const supportedAnswer = companionDraftAnswerSchema.parse({ groundingStatus: 'GROUNDED', blocks,
      ...(legacyActionDecision ? { actionDecision: legacyActionDecision } : {}) });
    const projected = await this.grounding.projectCompanionAnswer(supportedAnswer, bundle, signal, citations);
    if (projected.groundingStatus !== 'GROUNDED') {
      await this.finish(lease, 'FAILED', 'SOURCE_UNAVAILABLE', dispatchState, undefined, usage);
      return;
    }
    if (modelNarrative && (itemPairResolution.kind === 'NOT_REQUESTED' || verifiedItemPair)) state.modelNarrative = modelNarrative;
    else if (itemPairResolution.kind !== 'NOT_REQUESTED') delete state.modelNarrative;
    await this.finish(lease, 'COMPLETED', undefined, dispatchState, supportedAnswer, usage, bundle, false, undefined, undefined,
      'PERSONAL_ROADMAP_READ', undefined, state, answerProviderMode);
  }

  private async activeGeneration(tx: PrismaTypes.TransactionClient): Promise<number> {
    const [authority] = await tx.$queryRaw<Array<{ generation: number; state: string }>>`
      SELECT generation, state FROM ai_runtime_authorities WHERE id = 'ai' FOR SHARE
    `;
    if (!authority || authority.state !== 'ACTIVE' || !Number.isSafeInteger(authority.generation)) throw operatorError('UNAVAILABLE', 503);
    return authority.generation;
  }

  async authorityActive(): Promise<boolean> {
    const authority = await this.prisma.aiRuntimeAuthority.findUnique({ where: { id: 'ai' }, select: { state: true } });
    return authority?.state === 'ACTIVE';
  }

  onModuleInit() {
    if (isAiQualificationRuntime() || browserLiveSession()) return;
    if (resolveAiProcessRole() !== 'dispatcher') {
      this.startupCleanupTimer = setTimeout(() => {
        this.startupCleanupTimer = undefined;
        if (this.stopping) return;
        void this.cleanupExpired().then(result => console.info('[CompanionService] Cleanup completed', { stage: 'startup', ...result })).catch((error: unknown) => {
          this.logCleanupFailure('startup', error);
        });
      }, 1_500);
      this.startupCleanupTimer.unref();
      this.cleanupTimer = setInterval(() => {
        void this.cleanupExpired().then(result => console.info('[CompanionService] Cleanup completed', { stage: 'periodic', ...result })).catch((error: unknown) => {
          this.logCleanupFailure('periodic', error);
        });
      }, 900_000);
      this.cleanupTimer.unref();
    }
    if (this.config.enabled && canRunAiInlinePumps(resolveAiProcessRole())) {
      this.timer = setInterval(() => {
        void this.tick().catch(() => {
          console.warn('[CompanionService] Worker tick failed', { code: 'WORKER_TICK_FAILED' });
        });
      }, 1000);
      this.timer.unref();
    }
  }

  private logCleanupFailure(stage: 'startup' | 'periodic', error: unknown) {
    const rawCode = record(error) ? error.code : undefined;
    const errorCode = typeof rawCode === 'string' && /^(?:P\d{4}|ECONNRESET|ECONNREFUSED|ETIMEDOUT|EPIPE)$/u.test(rawCode)
      ? rawCode : 'UNCLASSIFIED';
    const detail = error instanceof Error ? error.message : '';
    const transactionReason = /unable to start|acquisition|start a transaction/iu.test(detail) ? 'START_TIMEOUT'
      : /expired|timeout|already closed/iu.test(detail) ? 'EXPIRED' : undefined;
    console.warn(`[CompanionService] ${stage === 'startup' ? 'Startup' : 'Periodic'} cleanup failed`, {
      code: 'CLEANUP_FAILED', stage, errorCode, ...(transactionReason ? { transactionReason } : {}),
    });
  }

  beginDrain() {
    this.stopping = true;
    clearInterval(this.timer);
    clearTimeout(this.startupCleanupTimer);
    this.startupCleanupTimer = undefined;
    clearInterval(this.cleanupTimer);
    for (const abort of this.aborts.values()) abort.abort();
  }
  async onModuleDestroy() {
    this.beginDrain();
    await this.currentTick;
  }

  abort(turnId: string) { this.aborts.get(turnId)?.abort(); }
  runClaimed(lease: CompanionLease, signal: AbortSignal, activeDeadlineAt: Date, backgroundJob?: AiBackgroundJob): Promise<'DEFERRED' | void> {
    return this.run(lease, signal, activeDeadlineAt.toISOString(), backgroundJob);
  }

  private async refreshRuntimeConfig(actor?: TaskActor) {
    if (!this.currentRuntimeProfile) return;
    const current = await this.currentRuntimeProfile(actor);
    this.config = { ...this.config, ...current, mode: current.enabled ? 'PROVIDER' : 'OFF', reason: current.enabled ? 'READY' : 'OFF' };
  }

  private async assertAdmission(actor: TaskActor) {
    validRole(actor);
    await this.refreshRuntimeConfig(actor);
    if (browserLiveSession()?.allows(actor.userId, undefined, 'COMPANION') === false) throw operatorError('UNAVAILABLE', 503);
    if (developmentSession()?.allows(actor.userId, undefined, 'COMPANION') === false) throw operatorError('UNAVAILABLE', 503);
    if (!this.config.enabled || this.config.mode === 'OFF') throw operatorError('UNAVAILABLE', 503);
  }

  async capabilities(actor: TaskActor): Promise<CompanionCapabilities> {
    validRole(actor);
    await this.refreshRuntimeConfig(actor);
    const allowed = this.config.enabled;
    const browserAllowed = browserLiveSession()?.allows(actor.userId, undefined, 'COMPANION') ?? true;
    const dev = developmentSession();
    const devAllowed = dev ? dev.allows(actor.userId, undefined, 'COMPANION') : true;
    const baseEnabled = Boolean(allowed && this.config.mode !== 'OFF' && browserAllowed && devAllowed);
    const readiness = baseEnabled && isProviderMode(this.config.mode)
      ? await this.provider.getCompanionReadiness?.()
      : undefined;
    const enabled = Boolean(
      baseEnabled
      && (!readiness || readiness.availabilityState === 'INFERENCE_READY' || readiness.availabilityState === 'CREATE_READY'),
    );
    const devExpired = Boolean(dev && (dev.isStopped() || !dev.withinWindow()));
    const devExhausted = Boolean(dev && !devExpired && !dev.hasRemainingBudget());
    const availabilityState: CompanionCapabilities['availabilityState'] = !allowed || this.config.mode === 'OFF'
      ? 'SAFE_OFF'
      : !browserAllowed || devExpired
        ? 'SESSION_EXPIRED'
        : devExhausted
          ? 'DEGRADED_CAPACITY'
          : !devAllowed
            ? 'SAFE_OFF'
            : readiness
              ? (readiness.availabilityState === 'CREATE_READY' ? 'INFERENCE_READY' : readiness.availabilityState)
              : 'INFERENCE_READY';
    const availabilityReason = !allowed || this.config.mode === 'OFF'
      ? (this.config.enabled ? 'POLICY_NOT_APPROVED' : this.config.reason)
      : !browserAllowed || devExpired
        ? 'SESSION_EXPIRED'
        : devExhausted
          ? 'DEV_SESSION_CAP_REACHED'
          : !devAllowed
            ? 'DEV_SESSION_UNAVAILABLE'
            : readiness?.availabilityReason ?? 'READY';
    const reason: CompanionCapabilities['reason'] = enabled
      ? 'READY'
      : readiness || dev
        ? 'DEPENDENCY_UNAVAILABLE'
        : allowed
          ? this.config.reason
          : this.config.enabled ? 'POLICY_NOT_APPROVED' : this.config.reason;
    const actionsEnabled = false;
    const imagesEnabled = false;
    const backupConsentProfile = baseEnabled ? await this.provider.getBackupConsentProfile?.() : undefined;
    const unifiedConsentRaw = await this.unified?.consentProfile(actor).catch(() => undefined);
    const unifiedConsentProfile = unifiedConsentRaw ? {
      termsVersion: unifiedConsentRaw.termsVersion,
      profileVersion: unifiedConsentRaw.profileVersion,
      disclosure: unifiedConsentRaw.disclosure,
      ...(unifiedConsentRaw.consentSummary ? { consentSummary: unifiedConsentRaw.consentSummary } : {}),
      ...(unifiedConsentRaw.disclosureSections?.length ? { disclosureSections: unifiedConsentRaw.disclosureSections } : {}),
    } : undefined;
    const activeTermsVersion = unifiedConsentProfile?.termsVersion ?? (enabled ? this.config.termsVersion : null);
    const activeProfileVersion = unifiedConsentProfile?.profileVersion ?? (enabled ? this.config.profileVersion : null);
    const accountConsent = await this.readAccountConsent(actor.userId, activeTermsVersion, activeProfileVersion);
    return companionCapabilitiesSchema.parse({
      unifiedEnabled: Boolean(unifiedConsentProfile),
      ...(unifiedConsentProfile ? { unifiedConsentProfile } : {}),
      enabled, mode: enabled ? 'READ_ONLY' : 'OFF', developmentPreview: enabled && this.config.mode === 'SCRIPTED',
      reason,
      availabilityState,
      availabilityReason,
      createAuthorized: false,
      termsVersion: enabled ? this.config.termsVersion : null,
      profileVersion: enabled ? this.config.profileVersion : null,
      accountConsent,
      ...(backupConsentProfile ? { backupConsentProfile } : {}),
      features: { history: true, actions: actionsEnabled, context: enabled && !!this.contexts, practice: false, images: imagesEnabled, memory: Boolean(unifiedConsentProfile) },
      ...(enabled ? {
        imagePolicy: {
          enabled: imagesEnabled,
          termsVersion: this.config.imagePolicy?.termsVersion ?? this.config.termsVersion!,
          profileVersion: this.config.imagePolicy?.profileVersion ?? this.config.profileVersion!,
          maxImages: 1,
          maxBytes: 5242880,
          maxPixels: 20000000,
          maxDimension: 8192,
          payloadTtlSeconds: 86400,
        },
      } : {}),
      bounds: COMPANION_BOUNDS,
    });
  }

  private async readAccountConsent(
    ownerId: string,
    activeTermsVersion: string | null,
    activeProfileVersion: string | null,
    db: Pick<PrismaService, 'aiAccountConsent' | 'learningCompanionConversation'> = this.prisma,
  ): Promise<CompanionAccountConsent> {
    const row = db.aiAccountConsent?.findUnique
      ? await db.aiAccountConsent.findUnique({ where: { ownerId } })
      : null;
    if (row) {
      const accepted = Boolean(
        !row.revokedAt
        && activeTermsVersion
        && activeProfileVersion
        && row.termsVersion === activeTermsVersion
        && row.profileVersion === activeProfileVersion,
      );
      return companionAccountConsentSchema.parse({
        accepted,
        termsVersion: row.termsVersion ?? null,
        profileVersion: row.profileVersion ?? null,
        acceptedAt: row.acceptedAt ? new Date(row.acceptedAt).toISOString() : null,
        revokedAt: row.revokedAt ? new Date(row.revokedAt).toISOString() : null,
      });
    }
    if (activeTermsVersion && activeProfileVersion && typeof db.learningCompanionConversation?.findFirst === 'function') {
      const prior = await db.learningCompanionConversation.findFirst({
        where: {
          ownerId,
          termsVersion: activeTermsVersion,
          profileVersion: activeProfileVersion,
          status: 'ACTIVE',
          payloadExpiresAt: { gt: new Date() },
        },
        orderBy: { acceptedAt: 'desc' },
        select: { termsVersion: true, profileVersion: true, acceptedAt: true },
      });
      if (prior && prior.termsVersion && prior.profileVersion) {
        return companionAccountConsentSchema.parse({
          accepted: true,
          termsVersion: prior.termsVersion,
          profileVersion: prior.profileVersion,
          acceptedAt: prior.acceptedAt ? new Date(prior.acceptedAt).toISOString() : new Date().toISOString(),
          revokedAt: null,
        });
      }
    }
    return companionAccountConsentSchema.parse({
      accepted: false,
      termsVersion: null,
      profileVersion: null,
      acceptedAt: null,
      revokedAt: null,
    });
  }

  private async assertAccountConsent(ownerId: string, termsVersion: string | null, profileVersion: string | null,
    db: Pick<PrismaService, 'aiAccountConsent' | 'learningCompanionConversation'> = this.prisma) {
    if (!(await this.readAccountConsent(ownerId, termsVersion, profileVersion, db)).accepted) throw operatorError('CONSENT_STALE');
  }

  private async recordAccountConsent(
    ownerId: string,
    termsVersion: string,
    profileVersion: string,
  ): Promise<CompanionAccountConsent> {
    const now = new Date();
    if (!this.prisma.aiAccountConsent?.upsert) throw operatorError('UNAVAILABLE', 503);
    const saved = await this.prisma.$transaction(async tx => {
      await operatorAdmissionLock(tx);
      return tx.aiAccountConsent.upsert({
        where: { ownerId },
        create: {
          ownerId,
          termsVersion,
          profileVersion,
          consentScope: 'CHAT_ONLY',
          acceptedAt: now,
          revokedAt: null,
        },
        update: {
          termsVersion,
          profileVersion,
          consentScope: 'CHAT_ONLY',
          acceptedAt: now,
          revokedAt: null,
        },
      });
    });
    return companionAccountConsentSchema.parse({
      accepted: true,
      termsVersion: saved.termsVersion,
      profileVersion: saved.profileVersion,
      acceptedAt: saved.acceptedAt ? new Date(saved.acceptedAt).toISOString() : null,
      revokedAt: null,
    });
  }

  private async rememberConversationConsent(ownerId: string, termsVersion: string, profileVersion: string) {
    if (!this.prisma.aiAccountConsent?.findUnique) return;
    const now = new Date();
    await this.prisma.$transaction(async tx => {
      await operatorAdmissionLock(tx);
      const existing = await tx.aiAccountConsent.findUnique({ where: { ownerId } });
      if (existing?.revokedAt || existing?.termsVersion === termsVersion && existing.profileVersion === profileVersion) return;
      if (existing) {
        await tx.aiAccountConsent.update({ where: { ownerId }, data: {
          termsVersion, profileVersion, consentScope: 'CHAT_ONLY', acceptedAt: now,
        } });
      } else {
        await tx.aiAccountConsent.create({ data: {
          ownerId, termsVersion, profileVersion, consentScope: 'CHAT_ONLY', acceptedAt: now, revokedAt: null,
        } });
      }
    });
  }

  async acceptAccountConsent(actor: TaskActor, raw: AcceptCompanionAccountConsentRequest): Promise<CompanionAccountConsent> {
    validRole(actor);
    const parsed = acceptCompanionAccountConsentRequestSchema.safeParse(raw);
    if (!parsed.success) throw operatorError('INVALID_INPUT', 400);
    await this.refreshRuntimeConfig(actor);
    const unifiedConsent = await this.unified?.consentProfile(actor).catch(() => undefined);
    const expectedTerms = unifiedConsent?.termsVersion ?? this.config.termsVersion;
    const expectedProfile = unifiedConsent?.profileVersion ?? this.config.profileVersion;
    if (!expectedTerms || !expectedProfile
      || parsed.data.termsVersion !== expectedTerms
      || parsed.data.profileVersion !== expectedProfile) {
      throw operatorError('CONSENT_STALE');
    }
    return this.recordAccountConsent(actor.userId, parsed.data.termsVersion, parsed.data.profileVersion);
  }

  async revokeAccountConsent(actor: TaskActor): Promise<CompanionAccountConsent> {
    validRole(actor);
    if (!this.prisma.aiAccountConsent?.findUnique) throw operatorError('UNAVAILABLE', 503);
    const now = new Date();
    const updated = await this.prisma.$transaction(async tx => {
      await operatorAdmissionLock(tx);
      const existing = await tx.aiAccountConsent.findUnique({ where: { ownerId: actor.userId } });
      if (existing?.revokedAt) return existing;
      return existing
        ? tx.aiAccountConsent.update({ where: { ownerId: actor.userId }, data: { revokedAt: now } })
        : tx.aiAccountConsent.create({ data: { ownerId: actor.userId, termsVersion: null, profileVersion: null,
          consentScope: 'CHAT_ONLY', acceptedAt: null, revokedAt: now } });
    });
    return companionAccountConsentSchema.parse({
      accepted: false,
      termsVersion: updated.termsVersion ?? null,
      profileVersion: updated.profileVersion ?? null,
      acceptedAt: updated.acceptedAt ? new Date(updated.acceptedAt).toISOString() : null,
      revokedAt: updated.revokedAt ? new Date(updated.revokedAt).toISOString() : null,
    });
  }

  async resolveContexts(actor: TaskActor, refs: CompanionContextRef[]) {
    validRole(actor);
    await this.assertActive(actor);
    if (!this.contexts) throw operatorError('UNAVAILABLE', 503);
    const deadline = timeoutSignal(new AbortController().signal, COMPANION_BOUNDS.retrievalTimeoutMs);
    try { return await this.contexts.resolveCompanionContexts(actor, refs, deadline.signal); }
    finally { deadline.close(); }
  }

  async createConversation(actor: TaskActor, input: CreateCompanionConversationRequest): Promise<CompanionConversationCreated> {
    validRole(actor);
    const parsed = createCompanionConversationRequestSchema.safeParse(input);
    if (!parsed.success) throw operatorError('INVALID_INPUT', 400);
    const request = parsed.data;
    if (request.engineVersion === 'UNIFIED_V1') {
      if (!this.unified) throw operatorError('UNAVAILABLE', 503);
      const created = await this.unified.createConversation(actor, request);
      await this.rememberConversationConsent(actor.userId, request.consent.termsVersion, request.consent.profileVersion);
      return created;
    }
    const requestHash = personalFingerprint({ actorId: actor.userId, request });
    return this.prisma.$transaction(async (tx) => {
      await operatorAdmissionLock(tx);
      const prior = await tx.learningCompanionConversation.findUnique({ where: { ownerId_requestId: { ownerId: actor.userId, requestId: request.requestId } } });
      if (prior) {
        if (prior.requestHash !== requestHash) throw operatorError('REQUEST_MISMATCH');
        return companionConversationCreatedSchema.parse({ conversationId: prior.id, revision: prior.revision });
      }
      await this.assertAdmission(actor);
      await this.activeGeneration(tx);
      if (request.consent.termsVersion !== this.config.termsVersion || request.consent.profileVersion !== this.config.profileVersion) throw operatorError('CONSENT_STALE');
      const operatorConsent = request.consent.operatorConsent;
      if (request.consent.scope === COMPANION_SHARED_CONSENT_SCOPE) {
        const policy = this.operatorTasks?.policy;
        const expectedTermsVersion = policy?.providerEnabled ? policy.provider?.termsVersion : policy?.version;
        if (!policy?.enabled || !operatorConsent || operatorConsent.profileVersion !== policy.profileVersion
          || operatorConsent.termsVersion !== expectedTermsVersion) throw operatorError('CONSENT_STALE');
      } else if (operatorConsent) throw operatorError('INVALID_INPUT', 400);
      const now = new Date();
      const conversation = await tx.learningCompanionConversation.create({ data: {
        id: randomUUID(), ownerId: actor.userId, requestId: request.requestId, requestHash,
        revision: 1, nextSequence: 1, status: 'ACTIVE', termsVersion: request.consent.termsVersion,
        profileVersion: request.consent.profileVersion, consentScope: request.consent.scope,
        operatorConsentTermsVersion: operatorConsent?.termsVersion ?? null,
        operatorConsentProfileVersion: operatorConsent?.profileVersion ?? null,
        payloadExpiresAt: new Date(now.getTime() + this.config.payloadRetentionMs),
        metadataExpiresAt: new Date(now.getTime() + Math.min(this.config.metadataRetentionMs, COMPANION_BOUNDS.metadataRetentionDays * 86_400_000)),
      } });
      return companionConversationCreatedSchema.parse({ conversationId: conversation.id, revision: conversation.revision });
    }, { timeout: 15_000 });
  }

  async updateConversationConsent(actor: TaskActor, conversationId: string, input: UpdateCompanionConversationConsentRequest): Promise<CompanionConversationCreated> {
    validRole(actor);
    const parsed = updateCompanionConversationConsentRequestSchema.safeParse(input);
    if (!parsed.success || !UUID_PATTERN.test(conversationId)) throw operatorError('INVALID_INPUT', 400);
    const request = parsed.data;
    await this.assertAdmission(actor);
    await this.assertActive(actor);
    if (request.consent.termsVersion !== this.config.termsVersion || request.consent.profileVersion !== this.config.profileVersion) {
      throw operatorError('CONSENT_STALE');
    }
    const operatorConsent = request.consent.operatorConsent;
    if (request.consent.scope === COMPANION_SHARED_CONSENT_SCOPE) {
      const policy = this.operatorTasks?.policy;
      const expectedTermsVersion = policy?.providerEnabled ? policy.provider?.termsVersion : policy?.version;
      if (!policy?.enabled || !operatorConsent || operatorConsent.profileVersion !== policy.profileVersion
        || operatorConsent.termsVersion !== expectedTermsVersion) throw operatorError('CONSENT_STALE');
    } else if (operatorConsent) throw operatorError('INVALID_INPUT', 400);
    return this.prisma.$transaction(async (tx) => {
      await operatorAdmissionLock(tx);
      await this.activeGeneration(tx);
      const conversation = await this.lockConversation(tx, conversationId);
      if (conversation.ownerId !== actor.userId) throw operatorError('NOT_FOUND', 404);
      if (conversation.status !== 'ACTIVE' || conversation.payloadExpiresAt <= new Date()) throw operatorError('EXPIRED');
      if (conversation.revision !== request.expectedRevision) throw operatorError('STALE_TASK');
      if (request.consent.termsVersion !== this.config.termsVersion || request.consent.profileVersion !== this.config.profileVersion) {
        throw operatorError('CONSENT_STALE');
      }
      if (request.consent.scope === COMPANION_SHARED_CONSENT_SCOPE) {
        const currentPolicy = this.operatorTasks?.policy;
        const currentTermsVersion = currentPolicy?.providerEnabled ? currentPolicy.provider?.termsVersion : currentPolicy?.version;
        if (!currentPolicy?.enabled || !operatorConsent || operatorConsent.profileVersion !== currentPolicy.profileVersion
          || operatorConsent.termsVersion !== currentTermsVersion) throw operatorError('CONSENT_STALE');
      }
      const updated = await tx.learningCompanionConversation.update({ where: { id: conversationId }, data: {
        revision: { increment: 1 },
        termsVersion: request.consent.termsVersion,
        profileVersion: request.consent.profileVersion,
        consentScope: request.consent.scope,
        operatorConsentTermsVersion: operatorConsent?.termsVersion ?? null,
        operatorConsentProfileVersion: operatorConsent?.profileVersion ?? null,
      } });
      return companionConversationCreatedSchema.parse({ conversationId, revision: updated.revision });
    }, { timeout: 15_000 }).then(async (result) => {
      await this.rememberConversationConsent(actor.userId, request.consent.termsVersion, request.consent.profileVersion);
      return result;
    });
  }

  private async lockConversation(tx: PrismaTypes.TransactionClient, id: string) {
    await tx.$queryRaw`SELECT id FROM learning_companion_conversations WHERE id = ${id} FOR UPDATE`;
    const conversation = await tx.learningCompanionConversation.findUnique({ where: { id } });
    if (!conversation) throw operatorError('NOT_FOUND', 404);
    return conversation;
  }

  private async getOwnedConversation(actor: TaskActor, id: string) {
    const conversation = await this.prisma.learningCompanionConversation.findFirst({ where: { id, ownerId: actor.userId } });
    if (!conversation) throw operatorError('NOT_FOUND', 404);
    return conversation;
  }

  private async projectStoredAnswer(value: unknown, signal: AbortSignal, actor?: TaskActor,
    contextRefs?: CompanionContextRef[], contextCitations?: CompanionContextCitation[], allowArchived = false,
    contextSnapshots?: CompanionContextSnapshot[]): Promise<CompanionAnswer> {
    const envelope = storedAnswerEnvelope(value);
    if (!envelope) return SOURCE_UNAVAILABLE_ANSWER;
    const selectedPrivateContexts = record(value) && Array.isArray(value.contextSummary)
      ? value.contextSummary.filter((context) => record(context) && record(context.ref)
        && (context.providerDisposition === 'LOCAL_ONLY' || (context.ref as any).kind === 'MY_ROADMAP')) as Array<{
          ref: CompanionContextRef; title: string; providerDisposition: CompanionProviderDisposition }>
      : [];
    if (selectedPrivateContexts.length) {
      const contextSummary = record(value) && Array.isArray(value.contextSummary) ? value.contextSummary : [];
      if (!actor || !this.contexts || !contextRefs || !contextSnapshots || contextSummary.length !== contextRefs.length) {
        return SOURCE_UNAVAILABLE_ANSWER;
      }
      try {
        const resolution = await this.contexts.resolveCompanionContexts(actor, contextRefs, signal);
        const stillAuthorized = resolution.rejected.length === 0 && resolution.contexts.length === contextRefs.length
          && selectedPrivateContexts.every((context) => {
            const index = contextSummary.findIndex((candidate) => record(candidate) && record(candidate.ref)
              && contextRefKey(candidate.ref as CompanionContextRef) === contextRefKey(context.ref));
            const current = resolution.contexts[index];
            return index >= 0 && current && contextRefKey(current.ref) === contextRefKey(context.ref)
              && (current.providerDisposition === context.providerDisposition
                || context.ref.kind === 'MY_ROADMAP' && current.providerDisposition === 'ELIGIBLE')
              && current.title === context.title;
          })
          && contextSnapshots.length === resolution.contexts.length
          && resolution.contexts.every((context, index) => contextRefKey(contextSnapshots[index]!.ref) === contextRefKey(context.ref)
            && contextSnapshots[index]!.contentHash === context.freshness.contentHash
            && contextSnapshots[index]!.roadmapRevision === context.freshness.roadmapRevision);
        if (!stillAuthorized) return SOURCE_UNAVAILABLE_ANSWER;
      } catch {
        return SOURCE_UNAVAILABLE_ANSWER;
      }
    }
    let currentCitations: CompanionContextCitation[] = contextCitations ?? [];
    const answerContextRefs = [...new Map([...(contextRefs ?? []), ...envelope.knowledgeBundle.passages.flatMap((passage) =>
      passage.target.kind === 'CONTEXT' ? [passage.target.ref] : [])].map((ref) => [contextRefKey(ref), ref])).values()];
    if (!contextCitations && actor && answerContextRefs.length > 0) {
      try {
        currentCitations = await this.currentContextCitations(actor, answerContextRefs, envelope.knowledgeBundle, signal, undefined, allowArchived);
      } catch {
        currentCitations = [];
      }
    }
    try {
      return companionAnswerSchema.parse(await this.grounding.projectCompanionAnswer(envelope.answer, envelope.knowledgeBundle, signal, currentCitations));
    }
    catch {
      if (hasGroundedContent(envelope.answer)) {
        const suppressedBlocks = envelope.answer.blocks.map((block) => ({
          text: block.evidence === 'GROUNDED' ? 'Chưa thể xác minh nguồn NexEdu lúc này. Vui lòng thử lại.' : block.text,
          evidence: 'GENERAL' as const,
          citationRefs: [],
        }));
        return companionAnswerSchema.parse({
          blocks: suppressedBlocks,
          groundingStatus: 'SOURCE_UNAVAILABLE',
          supportingSources: [],
          relatedResources: [],
          ...(envelope.knowledgeBundle.relatedLearning ? { relatedLearning: [] } : {}),
        });
      }
      return companionAnswerSchema.parse({ ...envelope.answer, groundingStatus: 'SOURCE_UNAVAILABLE',
        supportingSources: [], relatedResources: [],
        ...(envelope.knowledgeBundle.relatedLearning ? { relatedLearning: [] } : {}) });
    }
  }

  private async loadTurnAgentActivityMap(turnIds: string[], now: Date): Promise<Map<string, AiTurnAgentActivityV1>> {
    const result = new Map<string, AiTurnAgentActivityV1>();
    if (!turnIds.length || typeof this.prisma.aiUnifiedRun?.findMany !== 'function') return result;
    const runs = await this.prisma.aiUnifiedRun.findMany({
      where: { turnId: { in: turnIds }, purpose: 'MAIN', tombstonedAt: null },
      select: {
        id: true,
        turnId: true,
        status: true,
        children: {
          where: { tombstonedAt: null },
          orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
          select: {
            id: true,
            kind: true,
            status: true,
            sessionId: true,
            sessionStage: true,
            binding: true,
            joinedAt: true,
            createdAt: true,
            updatedAt: true,
            payloadExpiresAt: true,
            tombstonedAt: true,
            session: {
              select: {
                id: true,
                status: true,
                stage: true,
                goal: true,
                updatedAt: true,
                payloadExpiresAt: true,
                tombstonedAt: true,
              },
            },
            artifacts: {
              where: { status: 'AVAILABLE', tombstonedAt: null },
              orderBy: [{ createdAt: 'desc' }],
              take: 1,
              select: {
                id: true,
                payload: true,
                payloadExpiresAt: true,
              },
            },
          },
        },
      },
    });
    for (const run of runs) {
      if (!run.children.length) continue;
      const agents: AiTurnAgentActivityItemV1[] = [];
      for (const child of run.children) {
        if (child.kind !== 'KNOWLEDGE_ANALYST' && child.kind !== 'STUDY_COACH') continue;
        const parsedBinding = childTaskBindingV1Schema.safeParse(child.binding);
        const childExplicitEnded = ['CANCELLED', 'REVOKED', 'FAILED'].includes(child.status);
        const childExpired = !childExplicitEnded && (child.status === 'EXPIRED' || child.payloadExpiresAt <= now);
        let status: AiTurnAgentActivityItemV1['status'] = childExpired
          ? 'EXPIRED'
          : (['QUEUED', 'RUNNING', 'COMPLETED', 'FAILED', 'CANCELLED', 'UNKNOWN', 'STALE', 'EXPIRED'].includes(child.status)
            ? child.status as AiTurnAgentActivityItemV1['status']
            : 'UNKNOWN');
        if (!childExpired && child.kind === 'KNOWLEDGE_ANALYST' && child.status === 'COMPLETED' && !child.joinedAt) {
          status = 'RUNNING';
        }
        if (!childExpired && child.kind === 'STUDY_COACH' && child.session) {
          const sessionTerminalEnded = ['CANCELLED', 'REVOKED'].includes(child.session.status);
          const sessionExpired = child.session.status !== 'COMPLETED'
            && !sessionTerminalEnded
            && (child.session.status === 'EXPIRED' || child.session.payloadExpiresAt <= now);
          if (sessionExpired) status = 'EXPIRED';
          else if (child.session.status === 'ACTIVE' && child.status === 'COMPLETED') status = 'ACTIVE';
          else if (child.session.status === 'COMPLETED' && !child.session.tombstonedAt) status = 'COMPLETED';
          else if (['CANCELLED', 'EXPIRED', 'REVOKED'].includes(child.session.status)) {
            status = child.session.status as AiTurnAgentActivityItemV1['status'];
          }
        }
        const rawGoal = (parsedBinding.success ? parsedBinding.data.goal : undefined) ?? child.session?.goal;
        const goal = typeof rawGoal === 'string' && rawGoal.trim()
          ? rawGoal.trim().slice(0, 4000)
          : (child.kind === 'STUDY_COACH' ? 'Ôn tập kiến thức' : 'Phân tích chuyên sâu');
        const artifact = !childExpired && child.kind === 'KNOWLEDGE_ANALYST' && child.status === 'COMPLETED' && child.joinedAt
          ? child.artifacts.find(a => a.payloadExpiresAt > now)
          : undefined;
        const artifactPayload = record(artifact?.payload) ? artifact.payload : undefined;
        const artifactTitle = typeof artifactPayload?.title === 'string' && artifactPayload.title.trim()
          ? artifactPayload.title.trim().slice(0, 240)
          : undefined;
        const artifactSummary = typeof artifactPayload?.summary === 'string' && artifactPayload.summary.trim()
          ? artifactPayload.summary.trim().slice(0, 2000)
          : undefined;
        const sessionStageRaw = child.session?.stage ?? child.sessionStage;
        const sessionStage = sessionStageRaw && ['QUESTION', 'FEEDBACK', 'REVEALED', 'SUMMARY'].includes(sessionStageRaw)
          ? sessionStageRaw as AiTurnAgentActivityItemV1['sessionStage']
          : undefined;
        const followUpPlanned = child.kind === 'KNOWLEDGE_ANALYST' && parsedBinding.success && parsedBinding.data.followUpChildKind === 'STUDY_COACH';
        const handoffFromTaskId = parsedBinding.success ? parsedBinding.data.handoffFromTaskId : undefined;
        const completedAt = (status === 'COMPLETED' || status === 'ACTIVE') && child.joinedAt
          ? child.joinedAt.toISOString()
          : undefined;
        agents.push({
          taskId: child.id,
          kind: child.kind,
          status,
          goal,
          ...(!childExpired && child.sessionId ? { sessionId: child.sessionId } : {}),
          ...(!childExpired && sessionStage ? { sessionStage } : {}),
          ...(artifact ? { artifactId: artifact.id } : {}),
          ...(artifactTitle ? { artifactTitle } : {}),
          ...(artifactSummary ? { artifactSummary } : {}),
          ...(handoffFromTaskId ? { handoffFromTaskId } : {}),
          ...(followUpPlanned ? { followUpPlanned: true } : {}),
          startedAt: child.createdAt.toISOString(),
          updatedAt: (child.session?.updatedAt ?? child.updatedAt).toISOString(),
          ...(completedAt ? { completedAt } : {}),
        });
      }
      if (!agents.length) continue;
      const hasCoach = agents.some(a => a.kind === 'STUDY_COACH');
      const analyst = agents.find(a => a.kind === 'KNOWLEDGE_ANALYST');
      let overallStatus: AiTurnAgentActivityV1['overallStatus'] = 'COMPLETED';
      if (agents.some(a => a.status === 'QUEUED' || a.status === 'RUNNING')) {
        overallStatus = 'RUNNING';
      } else if (analyst?.status === 'COMPLETED' && analyst.followUpPlanned && !hasCoach && run.status === 'RUNNING') {
        overallStatus = 'HANDING_OFF';
      } else if (analyst?.followUpPlanned && ['FAILED', 'UNKNOWN'].includes(run.status)) {
        overallStatus = 'FAILED';
      } else if (agents.every(a => a.status === 'CANCELLED')) {
        overallStatus = 'CANCELLED';
      } else if (!agents.some(a => a.status === 'COMPLETED' || a.status === 'ACTIVE')
        && agents.some(a => ['FAILED', 'UNKNOWN', 'STALE', 'EXPIRED', 'REVOKED'].includes(a.status))) {
        overallStatus = 'FAILED';
      }
      const parsed = aiTurnAgentActivitySchema.safeParse({ overallStatus, agents: agents.slice(0, 4) });
      if (parsed.success) result.set(run.turnId, parsed.data);
    }
    return result;
  }

  private async turnView(turn: LearningCompanionTurn, conversationStatus: string, signal: AbortSignal, now = new Date(),
    agentActivity?: AiTurnAgentActivityV1): Promise<CompanionTurnView> {
    const status = parseTurnStatus(turn.status);
    const inputObj = record(turn.input) ? turn.input : undefined;
    const isPractice = inputObj?.mode === 'PRACTICE';
    const imageInputRefs = record(turn.input) && Array.isArray(turn.input.imageRefs) ? turn.input.imageRefs : undefined;
    let imageView: CompanionAttachmentView | undefined;
    let imageExpiredOrRevoked = false;
    if (imageInputRefs?.length === 1 && conversationStatus === 'ACTIVE' && turn.payloadExpiresAt > now) {
      const ref = imageInputRefs[0];
      if (record(ref) && typeof ref.attachmentId === 'string' && UUID_PATTERN.test(ref.attachmentId)) {
        try {
          imageView = await this.attachments.get(turn.ownerId, turn.conversationId, ref.attachmentId, turn.id);
          if (imageView.status !== 'READY' || imageView.expiresAt <= now.toISOString()) {
            imageExpiredOrRevoked = true;
            imageView = undefined;
          }
        } catch { imageView = undefined; }
      }
    }
    const imageUnavailable = turn.reason === 'ATTACHMENT_UNAVAILABLE' || Boolean(imageInputRefs?.length && !imageView);
    const restricted = imageUnavailable || (isPractice && Boolean(inputObj?.contextSnapshot || inputObj?.contextRefs))
      || (record(turn.input) && Array.isArray(turn.input.contextSnapshot) && turn.input.contextSnapshot.some((s: any) => s && s.private === 'restricted'));
    if (imageExpiredOrRevoked && !['QUEUED', 'RUNNING'].includes(turn.status)) {
      await this.prisma.learningCompanionTurn.updateMany({
        where: { id: turn.id, ownerId: turn.ownerId, status: turn.status },
        data: { input: Prisma.DbNull, result: Prisma.DbNull, reason: 'ATTACHMENT_UNAVAILABLE' },
      });
    }
    const payloadAvailable = !restricted && conversationStatus === 'ACTIVE' && turn.payloadExpiresAt > now;
    const composition = payloadAvailable ? storedComposition(turn.result) : undefined;
    const compositionRef = payloadAvailable ? companionCompositionRefV1Schema.safeParse(inputObj?.compositionRef) : undefined;
    const isHandoff = inputObj?.kind === 'ACTION_HANDOFF';
    const isResearchResult = inputObj?.kind === 'RESEARCH_RESULT';
    const actionBinding = isHandoff && record(inputObj?.actionBinding) ? inputObj.actionBinding : undefined;
    const actionPhase = actionBinding && typeof actionBinding.phase === 'string' ? actionBinding.phase : undefined;
    const actionTaskId = actionBinding && typeof actionBinding.taskId === 'string' && UUID_PATTERN.test(actionBinding.taskId)
      ? actionBinding.taskId : undefined;
    const actionRef = actionTaskId ? { kind: 'ROADMAP' as const, taskId: actionTaskId } : undefined;
    const expectedRevision = actionBinding && Number.isSafeInteger(actionBinding.expectedRevision) && Number(actionBinding.expectedRevision) > 0
      ? Number(actionBinding.expectedRevision) : undefined;
    const consentValue = actionBinding?.operatorConsent;
    const operatorConsent = record(consentValue) && consentValue.accepted === true
      && typeof consentValue.termsVersion === 'string' && typeof consentValue.profileVersion === 'string'
      ? { termsVersion: consentValue.termsVersion, profileVersion: consentValue.profileVersion, accepted: true as const } : undefined;
    const exactRecoveryAvailable = expectedRevision !== undefined && operatorConsent !== undefined;
    let legacyTaskId: string | undefined;
    if (payloadAvailable && actionPhase === 'PREPARED' && !exactRecoveryAvailable && this.operatorTasks && actionBinding
      && typeof actionBinding.goal === 'string') {
      const policy = this.operatorTasks.policy;
      if (policy.enabled && isAgentPolicyEnabled(policy)) {
        const task = await this.prisma.learningOperatorTask.findUnique({ where: {
          ownerId_requestId: { ownerId: turn.ownerId, requestId: String(actionBinding.operatorRequestId) },
        } });
        const payload = record(task?.payload) ? task.payload : undefined;
        const expectedTermsVersion = policy.providerEnabled ? policy.provider?.termsVersion : policy.version;
        const taskRequestHash = actionBinding.goal === maskOperatorGoal(actionBinding.goal)
          ? operatorRequestHash({ requestId: actionBinding.operatorRequestId, kind: 'GOAL_TO_SKILLS', goal: actionBinding.goal,
            consent: { termsVersion: expectedTermsVersion, profileVersion: policy.profileVersion, accepted: true } }) : undefined;
        if (task?.kind === 'GOAL_TO_SKILLS' && task.ownerId === turn.ownerId
          && task.requestId === actionBinding.operatorRequestId && payload?.goal === actionBinding.goal
          && task.requestHash === taskRequestHash
          && task.policyVersion === policy.version && task.manifestVersion === policy.manifestVersion
          && task.profileVersion === policy.profileVersion && task.consentVersion === expectedTermsVersion) legacyTaskId = task.id;
      }
    }
    const actionRecovery = payloadAvailable && actionPhase === 'PREPARED'
      && typeof actionBinding?.operatorRequestId === 'string' && UUID_PATTERN.test(actionBinding.operatorRequestId)
      ? {
          turnId: turn.id,
          requestId: actionBinding.operatorRequestId,
          phase: 'PREPARED' as const,
          reviewedGoal: typeof actionBinding.goal === 'string' ? actionBinding.goal : '',
          recoveryAvailable: exactRecoveryAvailable || legacyTaskId !== undefined,
          ...(expectedRevision !== undefined ? { expectedRevision } : {}),
          ...(operatorConsent ? { operatorConsent } : {}),
          ...(actionTaskId ?? legacyTaskId ? { taskId: actionTaskId ?? legacyTaskId } : {}),
        }
      : undefined;
    const inputText = isResearchResult || typeof actionBinding?.unifiedTurnId === 'string'
      ? undefined
      : payloadAvailable && isHandoff && typeof inputObj?.goal === 'string'
        ? truncateCompanionText(maskOperatorGoal(inputObj.goal),
          { maxCodePoints: COMPANION_BOUNDS.textChars, maxBytes: COMPANION_BOUNDS.requestBytes, graphemeAware: true })
        : payloadAvailable ? jsonText(turn.input) : undefined;
    const researchDelegationRef = payloadAvailable && record(turn.result)
      ? (() => {
          const parsedRef = researchDelegationRefV1Schema.safeParse(turn.result.researchDelegationRef);
          return parsedRef.success ? parsedRef.data : undefined;
        })()
      : undefined;
    const presentation = isResearchResult
      ? (() => {
          const parsedPres = payloadAvailable && record(turn.result)
            ? companionTurnPresentationV1Schema.safeParse(turn.result.presentation)
            : { success: false as const };
          if (parsedPres.success) return parsedPres.data;
          // Expired/redacted UC1 completion marker without leaking claim/excerpt/title
          const originTurnId = typeof inputObj?.originTurnId === 'string' && UUID_PATTERN.test(inputObj.originTurnId)
            ? inputObj.originTurnId : undefined;
          const researchTaskId = typeof inputObj?.researchTaskId === 'string' && UUID_PATTERN.test(inputObj.researchTaskId)
            ? inputObj.researchTaskId : undefined;
          const delegationId = typeof inputObj?.delegationId === 'string' && UUID_PATTERN.test(inputObj.delegationId)
            ? inputObj.delegationId : undefined;
          if (originTurnId && researchTaskId && delegationId) {
            return companionTurnPresentationV1Schema.parse({
              kind: 'RESEARCH_RESULT_EXPIRED',
              originTurnId,
              delegationId,
              taskId: researchTaskId,
              status: inputObj?.resultStatus === 'PARTIAL' ? 'PARTIAL' : 'COMPLETED',
            });
          }
          return undefined;
        })()
      : undefined;
    const storedResult = !isHandoff && payloadAvailable && status === 'COMPLETED' ? storedAnswerEnvelope(turn.result) : undefined;
    const storedActionDecision = storedResult?.answer.actionDecision;
    const turnActor: TaskActor = { userId: turn.ownerId, userRole: 'learner',
      traceId: safeCompanionTraceId(inputObj?.traceId, turn.id) };
    const turnContextRefs = Array.isArray(inputObj?.contextRefs) ? inputObj.contextRefs as CompanionContextRef[] : undefined;
    const effectiveContextRefs = storedResult?.readState?.contextRefs ?? turnContextRefs;
    const projectedAnswer = !isHandoff && !isPractice && payloadAvailable && status === 'COMPLETED'
      ? await this.projectStoredAnswer(turn.result, signal, turnActor, effectiveContextRefs, undefined,
        Boolean(storedResult?.readState), Array.isArray(inputObj?.contextSnapshot) ? inputObj.contextSnapshot as CompanionContextSnapshot[] : undefined) : undefined;
    const privateSummaryUnavailable = projectedAnswer?.groundingStatus === 'SOURCE_UNAVAILABLE'
      && record(turn.result) && Array.isArray(turn.result.contextSummary)
      && turn.result.contextSummary.some((context) => record(context)
        && (context.providerDisposition === 'LOCAL_ONLY' || record(context.ref) && context.ref.kind === 'MY_ROADMAP'));
    const modelNarrative = !privateSummaryUnavailable && projectedAnswer && storedResult?.readState?.modelNarrative
      && modelNarrativeMatchesProjectedAnswer(storedResult.readState.modelNarrative, projectedAnswer)
      ? sanitizeModelNarrativePassageRefs(storedResult.readState.modelNarrative,
        (storedResult.knowledgeBundle.passages ?? []).map((passage) => passage.refId)) : undefined;
    const answer = projectedAnswer
      ? companionAnswerSchema.parse({ ...projectedAnswer, ...(!privateSummaryUnavailable && storedResult?.readView ? { readView: storedResult.readView } : {}),
        ...(modelNarrative ? { modelNarrative } : {}),
        ...(!privateSummaryUnavailable && storedActionDecision ? { actionDecision: storedActionDecision } : {}) }) : projectedAnswer;
    let practice;
    if (isPractice && payloadAvailable && status === 'COMPLETED' && record(turn.result)) {
      try { practice = projectCompanionPractice(parseStoredCompanionPractice(turn.result.practice),
        z.record(z.string(), z.enum(['HINT', 'EXPLANATION'])).parse(turn.result.reveals ?? {})); } catch { /* Invalid stored payload is withheld. */ }
    }
    const usageJournal = record(turn.usageJournal) ? turn.usageJournal : undefined;
    const parsedJournal = parseBudgetJournal(usageJournal);
    const fallbackJournal = isCompanionFallbackJournalV3(parsedJournal) ? parsedJournal : undefined;
    const providerMode = usageJournal?.providerMode;
    const storedOrigin = storedResult && record(turn.result) && typeof turn.result.answerOrigin === 'string'
      && ['GEMINI', 'OPENROUTER', 'GROQ', 'DEEPSEEK', 'VIBI', 'OPENAI_COMPATIBLE', 'LOCAL', 'UNKNOWN', 'SCRIPTED'].includes(turn.result.answerOrigin)
      ? turn.result.answerOrigin as CompanionTurnView['answerOrigin']
      : undefined;
    const isUnifiedTurn = Boolean(inputObj?.unified);
    const answerOrigin = storedOrigin
      ?? (storedResult && fallbackJournal?.inferenceFallback.state === 'COMPLETED'
        ? companionProviderMode(fallbackJournal.inferenceFallback.activeProvider)
        : storedResult && typeof providerMode === 'string'
          && ['OPENROUTER', 'GROQ', 'DEEPSEEK', 'VIBI', 'OPENAI_COMPATIBLE', 'UNKNOWN', 'GEMINI', 'LOCAL'].includes(providerMode)
          ? providerMode as CompanionTurnView['answerOrigin']
          : storedResult ? (isUnifiedTurn ? 'UNKNOWN' : 'SCRIPTED') : undefined);
    const answerPurpose = storedResult && record(turn.result)
      && (turn.result.answerPurpose === 'CATALOG_LOOKUP' || turn.result.answerPurpose === 'PERSONAL_ROADMAP_READ')
      ? turn.result.answerPurpose : undefined;
    const researchUse = payloadAvailable && status === 'COMPLETED' && record(turn.result)
      ? (() => {
          const parsedUse = z.array(researchUseV1Schema).max(3).safeParse(turn.result.researchUse);
          return parsedUse.success && parsedUse.data.length > 0 ? parsedUse.data : undefined;
        })()
      : undefined;
    const contextSummary = !privateSummaryUnavailable && record(turn.result) && Array.isArray(turn.result.contextSummary)
      ? (turn.result.contextSummary as CompanionTurnView['contextSummary'])
      : undefined;
    const imageRefs = imageView && imageInputRefs?.length === 1 && record(imageInputRefs[0])
      ? [{ attachmentId: String(imageInputRefs[0].attachmentId), mimeType: imageView.mimeType, size: imageView.size }]
      : undefined;
    const contextSourceRefs = (turnContextRefs ?? []).map((ref) => ref.kind === 'LESSON'
      ? `LESSON:${ref.courseId}:${ref.lessonId}` : `${ref.kind}:${ref.id}`);
    const dispatchCertainty = ['NOT_SENT', 'SENT', 'UNKNOWN'].includes(turn.dispatchState) ? turn.dispatchState as 'NOT_SENT' | 'SENT' | 'UNKNOWN' : 'UNKNOWN';
    const projectedReason = status === 'UNKNOWN' ? 'UNKNOWN_OUTCOME' : imageUnavailable ? 'SOURCE_UNAVAILABLE'
      : ['LOCAL_QUOTA_DENIED', 'PROVIDER_QUOTA_EXCEEDED'].includes(turn.reason ?? '') ? 'QUOTA_EXCEEDED' : turn.reason;
    const harnessReason = aiHarnessReasonSchema.safeParse(projectedReason);
    const availability = status === 'UNKNOWN' || harnessReason.data === 'UNKNOWN_OUTCOME' ? 'UNKNOWN'
      : harnessReason.data === 'QUOTA_EXCEEDED' ? 'QUOTA_EXCEEDED'
        : ['UNAVAILABLE', 'SOURCE_UNAVAILABLE', 'INTEGRITY_FAILURE', 'BUSY'].includes(harnessReason.data ?? '')
          || ['PROVIDER_DISABLED', 'PROVIDER_POLICY_REQUIRED', 'PROVIDER_RESPONSE_INVALID', 'PROVIDER_TIMEOUT']
            .includes(turn.reason ?? '') ? 'UNAVAILABLE' : 'AVAILABLE';
    const harness = aiHarnessProjectionSchema.parse({ version: 1, runId: turn.id,
      ...(usageJournal && typeof usageJournal.requestId === 'string' && UUID_PATTERN.test(usageJournal.requestId)
        ? { requestId: usageJournal.requestId } : {}),
      phase: actionRef ? 'OWNER_EXECUTE' : turnContextRefs?.length ? 'CONTEXT' : 'CHAT',
      state: status, availability,
      dispatchCertainty, ...(fallbackJournal ? { inferenceRecovery: { mode: 'BACKUP' as const,
        state: fallbackJournal.inferenceFallback.state } } : {}), ...(harnessReason.success ? { reason: harnessReason.data } : {}),
      ...(turnContextRefs?.length ? { observation: { status: status === 'COMPLETED' ? 'data'
        : status === 'FAILED' ? 'unavailable' : status === 'UNKNOWN' ? 'retryable' : 'empty', sourceRefs: contextSourceRefs,
        truncated: Boolean(storedAnswerEnvelope(turn.result)?.truncated) } } : {}),
      resultStatus: status === 'UNKNOWN' ? 'UNKNOWN' : status === 'FAILED' ? 'FAILED' : status !== 'COMPLETED' ? 'NONE'
        : actionRef ? 'PREVIEW' : answer ? 'ANSWER' : 'NONE',
    });
    return companionTurnViewSchema.parse({
      turnId: turn.id, sequence: turn.sequence, status, revision: turn.revision, createdAt: turn.acceptedAt.toISOString(),
      ...(inputText ? { inputText: truncateCompanionText(maskOperatorGoal(inputText),
        { maxCodePoints: COMPANION_BOUNDS.textChars, maxBytes: COMPANION_BOUNDS.requestBytes, graphemeAware: true }) } : {}),
      ...(answer ? { result: answer } : {}),
      ...(storedResult?.clarification ? { clarification: storedResult.clarification } : {}),
      ...(!privateSummaryUnavailable && storedActionDecision ? { actionDecision: storedActionDecision } : {}),
      ...(isPractice ? {mode: 'PRACTICE'} : {}),
      ...(practice ? {practice, answerOrigin: 'SCRIPTED'} : {}),
      ...(payloadAvailable && status === 'COMPLETED' && (storedAnswerEnvelope(turn.result)?.truncated || isPractice && record(turn.result) && turn.result.truncated === true) ? { truncated: true } : {}),
      ...(answerOrigin ? { answerOrigin } : {}),
      ...(answerPurpose ? { answerPurpose } : {}),
      ...(contextSummary ? { contextSummary } : {}),
      ...(imageUnavailable ? { reason: 'ATTACHMENT_UNAVAILABLE' }
        : typeof turn.reason === 'string' && /^[A-Z0-9_]{1,120}$/u.test(turn.reason) ? { reason: turn.reason } : {}),
      ...(actionRef ? { actionRef } : {}),
      ...(composition && composition.origin.turnId === turn.id && composition.origin.conversationId === turn.conversationId
        ? { composition: compositionProgress(composition) } : {}),
      ...(compositionRef?.success ? { compositionRef: compositionRef.data } : {}),
      ...(researchUse ? { researchUse } : {}),
      ...(researchDelegationRef ? { researchDelegationRef } : {}),
      ...(presentation ? { presentation } : {}),
      harness,
      ...(agentActivity ? { agentActivity } : {}),
      ...(actionRecovery ? { actionRecovery } : {}),
      ...(imageRefs ? { imageRefs } : {})
    });
  }

  private async readTurnView(turn: LearningCompanionTurn, conversationStatus: string): Promise<CompanionTurnView> {
    const budget = timeoutSignal(new AbortController().signal, COMPANION_READBACK_TIMEOUT_MS);
    try {
      const now = new Date();
      const inputObj = record(turn.input) ? turn.input : undefined;
      const activityMap = inputObj?.unified ? await this.loadTurnAgentActivityMap([turn.id], now) : undefined;
      return await this.turnView(turn, conversationStatus, budget.signal, now, activityMap?.get(turn.id));
    }
    finally { budget.close(); }
  }

  private async reconcileVisibleComposition(actor: TaskActor, turn: LearningCompanionTurn): Promise<LearningCompanionTurn> {
    const locator = readCompanionRecoveryLocator(turn.usageJournal);
    if (!storedComposition(turn.result) || !locator || locator.originTurnId !== turn.id
      || (!locator.childTaskId && !locator.nativeCloneTurnId)) return turn;
    await this.loadComposition(actor, turn.conversationId, turn.id);
    return await this.prisma.learningCompanionTurn.findFirst({ where: { id: turn.id, ownerId: actor.userId,
      conversationId: turn.conversationId } }) ?? turn;
  }

  private async conversationView(conversation: LearningCompanionConversation, actor: TaskActor, cursor?: string, pageSize?: unknown): Promise<CompanionConversationView> {
    const statusResult = companionConversationStatusSchema.safeParse(conversation.status);
    if (!statusResult.success) throw operatorError('INTEGRITY_FAILURE', 500);
    const status = statusResult.data;
    if (status === 'DELETED') return companionConversationViewSchema.parse({ conversationId: conversation.id,
      revision: conversation.revision, status, turns: [], nextCursor: null });
    const limit = boundedPageSize(pageSize);
    const after = cursorSequence(cursor, actor.userId, conversation.id);
    const rows = await this.prisma.learningCompanionTurn.findMany({ where: { ownerId: actor.userId, conversationId: conversation.id,
      ...(after ? { sequence: { gt: after } } : {}) }, orderBy: { sequence: 'asc' }, take: limit + 1 });
    const hasMore = rows.length > limit;
    const page = rows.slice(0, limit);
    const nextCursor = hasMore && page.length ? cursorFor(actor.userId, conversation.id, page.at(-1)!.sequence) : null;
    const now = new Date();
    const unifiedTurnIds = page.filter(t => record(t.input) && Boolean(t.input.unified)).map(t => t.id);
    const activityMap = await this.loadTurnAgentActivityMap(unifiedTurnIds, now);
    const reconciledTurns: LearningCompanionTurn[] = [];
    for (const turn of page) reconciledTurns.push(await this.reconcileVisibleComposition(actor, turn));
    const projectionBudget = timeoutSignal(new AbortController().signal, COMPANION_READBACK_TIMEOUT_MS);
    let turns: CompanionTurnView[];
    try {
      // Page size bounds parallel reads; earlier turns must not consume later turns' validation time.
      turns = await Promise.all(reconciledTurns.map(turn =>
        this.turnView(turn, status, projectionBudget.signal, now, activityMap.get(turn.id))));
    } finally { projectionBudget.close(); }
    const consent = status === 'ACTIVE' && conversation.payloadExpiresAt instanceof Date && conversation.payloadExpiresAt > new Date()
      && conversation.profileVersion && conversation.termsVersion ? { profileVersion: conversation.profileVersion,
        termsVersion: conversation.termsVersion, scope: conversation.consentScope === COMPANION_SHARED_CONSENT_SCOPE
          ? COMPANION_SHARED_CONSENT_SCOPE : 'CHAT_ONLY',
        ...(conversation.consentScope === COMPANION_SHARED_CONSENT_SCOPE && conversation.operatorConsentTermsVersion
          && conversation.operatorConsentProfileVersion ? { operatorConsent: {
              termsVersion: conversation.operatorConsentTermsVersion, profileVersion: conversation.operatorConsentProfileVersion,
            } } : {}),
        expiresAt: conversation.payloadExpiresAt.toISOString() } : undefined;
    const workingState = parseWorkingState((conversation as { workingState?: unknown }).workingState);
    return companionConversationViewSchema.parse({ conversationId: conversation.id, revision: conversation.revision, status,
      engineVersion: conversation.engineVersion,
      ...(workingState?.workflowMode ? { workflowMode: workingState.workflowMode } : {}),
      ...(workingState?.roadmapWorkflow ? { roadmapWorkflow: workingState.roadmapWorkflow } : {}),
      turns, nextCursor, ...(consent ? { consent } : {}) });
  }

  async listConversations(actor: TaskActor, cursor?: string, pageSize?: unknown): Promise<CompanionConversationList> {
    validRole(actor);
    const limit = boundedPageSize(pageSize);
    const position = cursorConversationListPosition(cursor, actor.userId);
    const now = new Date();
    const rows = await this.prisma.learningCompanionConversation.findMany({
      where: {
        ownerId: actor.userId,
        status: 'ACTIVE',
        payloadExpiresAt: { gt: now },
        ...(position ? {
          OR: [
            { acceptedAt: { lt: new Date(position.createdAt) } },
            { acceptedAt: new Date(position.createdAt), id: { lt: position.id } },
          ],
        } : {}),
      },
      orderBy: [
        { acceptedAt: 'desc' },
        { id: 'desc' },
      ],
      take: limit + 1,
      include: {
        _count: {
          select: { turns: { where: { status: 'COMPLETED' } } },
        },
        turns: {
          where: { status: 'COMPLETED' },
          orderBy: { sequence: 'asc' },
          take: 3,
          select: { sequence: true, input: true, acceptedAt: true },
        },
      },
    });

    const hasMore = rows.length > limit;
    const page = rows.slice(0, limit);
    const nextCursor = hasMore && page.length
      ? cursorForConversationList(actor.userId, page.at(-1)!.acceptedAt.toISOString(), page.at(-1)!.id)
      : null;

    const items: CompanionConversationSummary[] = page.map((conv) => {
      const firstInput = conv.turns.map((t) => {
        if (!record(t.input) || t.input.contextSnapshot || t.input.lineage) return undefined;
        if (typeof t.input.text === 'string' && t.input.text.trim()) return t.input.text.trim();
        if (typeof t.input.goal === 'string' && t.input.goal.trim()) return t.input.goal.trim();
        return undefined;
      }).find(Boolean);

      const title = firstInput
        ? maskOperatorGoal(firstInput).replace(/[\r\n\t]+/g, ' ').trim().slice(0, 80) || 'Hội thoại mới'
        : 'Hội thoại mới';

      const lastTurnDate = conv.turns.length ? conv.turns.at(-1)!.acceptedAt : conv.acceptedAt;
      const lastActivity = new Date(Math.max(conv.acceptedAt.getTime(), conv.updatedAt.getTime(), lastTurnDate.getTime())).toISOString();

      return companionConversationSummarySchema.parse({
        id: conv.id,
        title,
        createdAt: conv.acceptedAt.toISOString(),
        lastActivity,
        status: conv.status,
        turnCount: (conv as any)._count?.turns ?? conv.turns.length,
      });
    });

    return companionConversationListSchema.parse({ items, nextCursor });
  }

  async getConversation(actor: TaskActor, id: string, cursor?: string, pageSize?: unknown): Promise<CompanionConversationView> {
    validRole(actor);
    if (!UUID_PATTERN.test(id)) throw operatorError('INVALID_INPUT', 400);
    let conversation = await this.getOwnedConversation(actor, id);
    const now = new Date();
    if (conversation.status === 'ACTIVE' && conversation.payloadExpiresAt <= now) {
      await this.expireConversationIfDue(actor, id, now);
      conversation = await this.getOwnedConversation(actor, id);
    }
    return this.conversationView(conversation, actor, cursor, pageSize);
  }

  async authorizeAttachment(input: {
    ownerId: string; conversationId: string; requestId?: string; attachmentId?: string;
    operation: 'INIT' | 'UPLOAD' | 'READ' | 'INFER';
  }): Promise<{ allowed: boolean; expiresAt?: string; policyVersion?: string }> {
    const now = new Date();
    const conversation = await this.prisma.learningCompanionConversation.findFirst({
      where: { id: input.conversationId, ownerId: input.ownerId, status: 'ACTIVE', payloadExpiresAt: { gt: now } },
      select: { payloadExpiresAt: true, termsVersion: true, profileVersion: true },
    });
    if (!conversation) return { allowed: false };
    const policy = this.config.imagePolicy;
    if (!policy?.enabled || conversation.termsVersion !== this.config.termsVersion
      || conversation.profileVersion !== this.config.profileVersion) return { allowed: false };
    if (input.operation === 'READ' || input.operation === 'INFER') {
      if (!input.attachmentId) return { allowed: false };
      const boundTurn = await this.prisma.learningCompanionTurn.findFirst({
        where: { ownerId: input.ownerId, conversationId: input.conversationId, payloadExpiresAt: { gt: now },
          input: { path: ['imageBinding', 'attachmentId'], equals: input.attachmentId } },
        select: { input: true },
      });
      if (input.operation === 'INFER' && !boundTurn) return { allowed: false };
      if (boundTurn) {
        const turnInput = record(boundTurn.input) ? boundTurn.input : undefined;
        const binding = record(turnInput?.imageBinding) ? turnInput.imageBinding : undefined;
        const consent = record(turnInput?.imageConsent) ? turnInput.imageConsent : undefined;
        if (binding?.attachmentId !== input.attachmentId || binding.termsVersion !== policy.termsVersion
          || binding.profileVersion !== policy.profileVersion || consent?.accepted !== true
          || consent.termsVersion !== policy.termsVersion || consent.profileVersion !== policy.profileVersion) return { allowed: false };
      }
    }
    return { allowed: true, expiresAt: conversation.payloadExpiresAt.toISOString(), policyVersion: this.config.policyVersion };
  }

  private async attachmentConversation(actor: TaskActor, conversationId: string) {
    validRole(actor);
    await this.assertActive(actor);
    if (!UUID_PATTERN.test(conversationId)) throw operatorError('INVALID_INPUT', 400);
    const conversation = await this.getOwnedConversation(actor, conversationId);
    if (conversation.status !== 'ACTIVE' || conversation.payloadExpiresAt <= new Date()) throw operatorError('EXPIRED');
    return conversation;
  }

  async initializeAttachment(actor: TaskActor, conversationId: string, input: InitCompanionAttachmentRequest) {
    const parsed = initCompanionAttachmentRequestSchema.safeParse(input);
    if (!parsed.success) throw operatorError('INVALID_INPUT', 400);
    const policy = this.config.imagePolicy;
    if (!policy?.enabled || parsed.data.consent.termsVersion !== policy.termsVersion
      || parsed.data.consent.profileVersion !== policy.profileVersion) throw operatorError('PROVIDER_POLICY_REQUIRED', 403);
    const conversation = await this.attachmentConversation(actor, conversationId);
    if (conversation.termsVersion !== this.config.termsVersion || conversation.profileVersion !== this.config.profileVersion) throw operatorError('CONSENT_STALE', 409);
    const requestHash = personalFingerprint({ ownerId: actor.userId, conversationId, descriptor: {
      filename: parsed.data.filename, mimeType: parsed.data.mimeType, size: parsed.data.size,
    } });
    return this.attachments.initialize(actor.userId, conversationId, parsed.data.requestId, requestHash, parsed.data, actor.traceId);
  }

  async uploadAttachment(actor: TaskActor, conversationId: string, attachmentId: string, source: Readable, signal: AbortSignal,
    expectedLength?: number) {
    await this.attachmentConversation(actor, conversationId);
    if (!UUID_PATTERN.test(attachmentId)) throw operatorError('INVALID_INPUT', 400);
    try { return await this.attachments.upload(actor.userId, conversationId, attachmentId, source, actor.traceId, signal, expectedLength); }
    catch (error) {
      if (!(record(error) && error.code === 'UPLOAD_IN_PROGRESS')) {
        await this.attachments.revoke(actor.userId, conversationId, attachmentId, actor.traceId).catch(() => undefined);
      }
      throw error;
    }
  }

  async completeAttachment(actor: TaskActor, conversationId: string, attachmentId: string) {
    await this.attachmentConversation(actor, conversationId);
    if (!UUID_PATTERN.test(attachmentId)) throw operatorError('INVALID_INPUT', 400);
    const { sha256: _sha256, ...view } = await this.attachments.complete(actor.userId, conversationId, attachmentId, actor.traceId);
    return companionAttachmentViewSchema.parse(view);
  }

  async getAttachment(actor: TaskActor, conversationId: string, attachmentId: string): Promise<CompanionAttachmentView> {
    validRole(actor); await this.assertActive(actor); await this.getOwnedConversation(actor, conversationId);
    if (!UUID_PATTERN.test(attachmentId)) throw operatorError('INVALID_INPUT', 400);
    const { sha256: _sha256, ...view } = await this.attachments.get(actor.userId, conversationId, attachmentId, actor.traceId);
    return companionAttachmentViewSchema.parse(view);
  }

  async getAttachmentContent(actor: TaskActor, conversationId: string, attachmentId: string) {
    await this.attachmentConversation(actor, conversationId);
    if (!UUID_PATTERN.test(attachmentId)) throw operatorError('INVALID_INPUT', 400);
    const content = await this.attachments.content(actor.userId, conversationId, attachmentId, 'READ', actor.traceId);
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(content.mimeType)) throw operatorError('UNAVAILABLE', 503);
    return { bytes: content.bytes, mimeType: content.mimeType };
  }

  async revokeAttachment(actor: TaskActor, conversationId: string, attachmentId: string) {
    validRole(actor); await this.assertActive(actor); await this.getOwnedConversation(actor, conversationId);
    if (!UUID_PATTERN.test(attachmentId)) throw operatorError('INVALID_INPUT', 400);
    return this.attachments.revoke(actor.userId, conversationId, attachmentId, actor.traceId);
  }

  async createTurn(actor: TaskActor, conversationId: string, input: CreateCompanionTurnRequest): Promise<CompanionTurnAccepted> {
    validRole(actor);
    const parsed = createCompanionTurnRequestSchema.safeParse(input);
    if (!parsed.success || !UUID_PATTERN.test(conversationId)) throw operatorError('INVALID_INPUT', 400);
    const parsedRequest = parsed.data;
    if ('clarificationReply' in parsedRequest) {
      if (!this.unified) throw operatorError('INVALID_INPUT', 400);
      const conversation = await this.prisma.learningCompanionConversation.findFirst({ where: { id: conversationId, ownerId: actor.userId },
        select: { engineVersion: true, termsVersion: true, profileVersion: true } });
      if (!conversation) throw operatorError('NOT_FOUND', 404);
      if (conversation.engineVersion !== 'UNIFIED_V1') throw operatorError('INVALID_INPUT', 400);
      await this.assertAccountConsent(actor.userId, conversation.termsVersion, conversation.profileVersion);
      const accepted = await this.unified.createTurn(actor, conversationId, parsedRequest);
      this.emitJobEnqueued();
      return accepted;
    }
    const request = parsedRequest;
    if (this.unified) {
      const conversation = await this.prisma.learningCompanionConversation.findFirst({ where: { id: conversationId, ownerId: actor.userId },
        select: { engineVersion: true, termsVersion: true, profileVersion: true } });
      if (conversation?.engineVersion === 'UNIFIED_V1') {
        await this.assertAccountConsent(actor.userId, conversation.termsVersion, conversation.profileVersion);
        const accepted = await this.unified.createTurn(actor, conversationId, request);
        this.emitJobEnqueued();
        return accepted;
      }
    }
    const browser = browserLiveSession();
    if (browser && (!browser.allows(actor.userId, undefined, 'COMPANION') || request.backupConsent || request.contextRefs?.some((ref: CompanionContextRef) =>
      ref.kind !== 'SKILL_ROADMAP' || !browser.definition.publicRoadmapIds.includes(ref.id)))) {
      throw operatorError('OUTSIDE_SCOPE', 403);
    }
    if (developmentSession()?.definition.operational && (request.imageRefs?.length
      || request.contextRefs?.some((ref: CompanionContextRef) => ref.kind !== 'SKILL_ROADMAP'))) {
      throw operatorError('OUTSIDE_SCOPE', 403);
    }
    const requestHash = personalFingerprint({ actorId: actor.userId, conversationId, request });
    const existing = await this.prisma.learningCompanionTurn.findUnique({
      where: { ownerId_requestId: { ownerId: actor.userId, requestId: request.requestId } },
    });
    if (existing) {
      if (existing.requestHash !== requestHash) throw operatorError('REQUEST_MISMATCH');
      return companionTurnAcceptedSchema.parse({ conversationId: existing.conversationId, turnId: existing.id, revision: existing.conversationRevision });
    }
    await this.assertAccountConsent(actor.userId, this.config.termsVersion, this.config.profileVersion);
    if (request.mode === 'PRACTICE' || request.imageRefs) throw operatorError('UNAVAILABLE', 503);
    if (request.backupConsent) {
      const currentBackupProfile = await this.provider.getBackupConsentProfile?.();
      if (!currentBackupProfile || request.backupConsent.profileVersion !== currentBackupProfile.profileVersion
        || request.backupConsent.termsVersion !== currentBackupProfile.termsVersion) throw operatorError('CONSENT_STALE');
    }
    let imageExpiresAt: Date | undefined;
    let imageMetadata: InternalCompanionAttachmentView | undefined;
    const pendingImageRefs = (request as { imageRefs?: Array<{ attachmentId: string }> }).imageRefs;
    if (pendingImageRefs) {
      const attachmentId = pendingImageRefs[0]!.attachmentId;
      imageMetadata = await this.attachments.get(actor.userId, conversationId, attachmentId, actor.traceId);
      imageExpiresAt = new Date(imageMetadata.expiresAt);
      if (imageMetadata.status !== 'READY' || !imageMetadata.sha256 || !Number.isFinite(imageExpiresAt.getTime()) || imageExpiresAt <= new Date()) {
        throw operatorError('EXPIRED');
      }
    }
    if (this.requiresCompanionCapacity(actor, request)) await this.assertProviderCapacity('companion-text',
      this.backupHoldAdmissionGrant(request));
    const admittedTurnId = randomUUID();
    const correlationId = safeCompanionTraceId(actor.traceId, admittedTurnId);
    let created = false;
    const accepted = await this.prisma.$transaction(async (tx) => {
      await operatorAdmissionLock(tx);
      const prior = await tx.learningCompanionTurn.findUnique({ where: { ownerId_requestId: { ownerId: actor.userId, requestId: request.requestId } } });
      if (prior) {
        if (prior.requestHash !== requestHash) throw operatorError('REQUEST_MISMATCH');
        return companionTurnAcceptedSchema.parse({ conversationId: prior.conversationId, turnId: prior.id, revision: prior.conversationRevision });
      }
      await this.assertAdmission(actor);
      const writerGeneration = await this.activeGeneration(tx);
      if (!await readBackgroundTransportLane(tx)) throw operatorError('UNAVAILABLE', 503);
      const conversation = await this.lockConversation(tx, conversationId);
      if (conversation.ownerId !== actor.userId) throw operatorError('NOT_FOUND', 404);
      if (browser && conversation.acceptedAt.getTime() < browser.startsAt) throw operatorError('OUTSIDE_SCOPE', 403);
      if (conversation.status !== 'ACTIVE' || conversation.payloadExpiresAt <= new Date()) throw operatorError('EXPIRED');
      if (conversation.termsVersion !== this.config.termsVersion || conversation.profileVersion !== this.config.profileVersion) throw operatorError('CONSENT_STALE');
      await this.assertAccountConsent(actor.userId, conversation.termsVersion, conversation.profileVersion, tx);
      if (conversation.consentScope !== 'CHAT_ONLY' && conversation.consentScope !== COMPANION_SHARED_CONSENT_SCOPE) throw operatorError('CONSENT_STALE');
      if (conversation.revision !== request.expectedRevision) throw operatorError('STALE_TASK');

      const now = new Date();
      const liveTurns = { status: { in: [...TURN_PAYLOAD_STATUSES] } };
      const activeOperator = await tx.learningOperatorTask.findFirst({ where: { ownerId: actor.userId,
        status: { in: [...OPERATOR_EXECUTING_STATUSES] }, expiresAt: { gt: now } }, select: { id: true } });
      const anyActorTurn = await tx.learningCompanionTurn.findFirst({ where: { ...liveTurns, ownerId: actor.userId }, select: { id: true } });
      if (activeOperator || anyActorTurn) throw operatorError('BUSY', 429);

      const globalTurns = await tx.learningCompanionTurn.count({ where: liveTurns });
      const globalOperatorJobs = await tx.learningOperatorTask.count({ where: { status: { in: [...OPERATOR_EXECUTING_STATUSES] }, expiresAt: { gt: now } } });
      if (globalTurns + globalOperatorJobs >= this.config.maxLiveJobs) throw operatorError('BUSY', 429);

      const nextRevision = conversation.revision + 1;
      const turn = await tx.learningCompanionTurn.create({ data: {
        id: admittedTurnId, conversationId, ownerId: actor.userId, requestId: request.requestId, requestHash,
        sequence: conversation.nextSequence, conversationRevision: nextRevision, backgroundRevision: 1,
        status: 'QUEUED', revision: 1, writerGeneration,
        input: operatorJson({
          traceId: correlationId,
          text: maskOperatorGoal(request.text),
          ...(request.backupConsent ? { backupConsent: request.backupConsent } : {}),
          ...(request.contextRefs ? { contextRefs: request.contextRefs } : {}),
          ...(request.contextSnapshot ? { contextSnapshot: request.contextSnapshot } : {}),
          ...(request.imageRefs && imageMetadata ? { imageRefs: request.imageRefs, imageConsent: request.imageConsent,
            imageBinding: { attachmentId: imageMetadata.attachmentId, sha256: imageMetadata.sha256, mimeType: imageMetadata.mimeType,
              size: imageMetadata.size, expiresAt: imageMetadata.expiresAt,
              termsVersion: request.imageConsent!.termsVersion, profileVersion: request.imageConsent!.profileVersion } } : {}),
          ...(request.mode === 'PRACTICE' ? { payloadVersion: 2, mode: 'PRACTICE', practice: request.practice } : {}),
        }), dispatchState: 'NOT_SENT',
        payloadExpiresAt: imageExpiresAt && imageExpiresAt < conversation.payloadExpiresAt ? imageExpiresAt : conversation.payloadExpiresAt,
        metadataExpiresAt: conversation.metadataExpiresAt,
      } });
      await tx.learningCompanionConversation.update({ where: { id: conversation.id }, data: {
        revision: { increment: 1 }, nextSequence: { increment: 1 },
      } });
      await enqueueBackgroundJob(tx, { kind: 'RUN_COMPANION', targetId: turn.id, targetRevision: turn.backgroundRevision,
        writerGeneration: turn.writerGeneration, profileVersion: conversation.profileVersion, expiresAt: turn.payloadExpiresAt.toISOString(),
        traceId: correlationId, causationId: request.requestId });
      created = true;
      return companionTurnAcceptedSchema.parse({ conversationId, turnId: turn.id, revision: nextRevision });
    }, { timeout: 15_000 });
    if (created) {
      console.info('[CompanionService] Turn admitted', { code: 'TURN_ADMITTED', turnId: accepted.turnId, traceId: correlationId });
      this.emitJobEnqueued();
    }
    return accepted;
  }

  private async bindPreparedRoadmapAction(actor: TaskActor, conversationId: string, turnId: string, requestId: string,
    requestHash: string, goal: string, taskId: string, expectedRevision?: number,
    operatorConsent?: CreateCompanionRoadmapActionRequest['operatorConsent'], replayHash?: string) {
    await this.prisma.$transaction(async (tx) => {
      await operatorAdmissionLock(tx);
      const conversation = await this.lockConversation(tx, conversationId);
      if (conversation.ownerId !== actor.userId) throw operatorError('NOT_FOUND', 404);
      if (conversation.status !== 'ACTIVE' || conversation.payloadExpiresAt <= new Date()) return;
      const current = await lockCompanionTurn(tx, turnId);
      const binding = record(current.input) && record(current.input.actionBinding) ? current.input.actionBinding : undefined;
      if (current.ownerId !== actor.userId || current.conversationId !== conversationId || current.status !== 'COMPLETED'
        || current.payloadExpiresAt <= new Date() || !record(current.input) || current.input.kind !== 'ACTION_HANDOFF'
        || !binding || binding.operatorRequestId !== requestId || binding.requestHash !== requestHash
        || binding.goal !== maskOperatorGoal(goal)) throw operatorError('REQUEST_MISMATCH');
      if (binding.phase === 'BOUND') {
        if (binding.taskId !== taskId) throw operatorError('REQUEST_MISMATCH');
        return;
      }
      if (binding.phase !== 'PREPARED') throw operatorError('RECOVERY_UNAVAILABLE');
      const task = await tx.learningOperatorTask.findFirst({ where: { id: taskId, ownerId: actor.userId, requestId } });
      const payload = record(task?.payload) ? task.payload : undefined;
        const isEditOwnedBinding = binding.kind === 'EDIT_OWNED_ROADMAP';
      const payloadMatches = isEditOwnedBinding
        ? Boolean(task && task.kind === 'EDIT_OWNED_ROADMAP'
          && serviceBodyHash({ operations: payload?.operations ?? null, recipe: payload?.recipe ?? null })
          === serviceBodyHash({ operations: binding.operations ?? null, recipe: binding.recipe ?? null }))
        : Boolean(task && task.kind === 'GOAL_TO_SKILLS' && payload?.goal === maskOperatorGoal(goal)
          && serviceBodyHash(payload?.compositionDraft ?? null) === serviceBodyHash(binding.compositionDraft ?? null)
          && serviceBodyHash(payload?.append ?? null) === serviceBodyHash(binding.append ?? null));
      if (!payloadMatches) throw operatorError('RECOVERY_UNAVAILABLE');
      await tx.learningCompanionTurn.update({ where: { id: current.id }, data: {
        input: operatorJson({ kind: 'ACTION_HANDOFF', goal: maskOperatorGoal(goal), actionBinding: {
          phase: 'BOUND', goal: maskOperatorGoal(goal), requestHash, operatorRequestId: requestId, taskId,
          ...(typeof binding.unifiedTurnId === 'string' ? { unifiedTurnId: binding.unifiedTurnId } : {}),
          ...(isEditOwnedBinding ? { kind: 'EDIT_OWNED_ROADMAP', operations: binding.operations, recipe: binding.recipe } : {}),
          ...(typeof binding.taskRequestHash === 'string' ? { taskRequestHash: binding.taskRequestHash } : {}),
          ...(expectedRevision !== undefined ? { expectedRevision } : {}), ...(operatorConsent ? { operatorConsent } : {}),
          ...(replayHash ? { replayHash } : {}),
          ...(Array.isArray(binding.selectedSkillRoadmapIds) && binding.selectedSkillRoadmapIds.length
            ? { selectedSkillRoadmapIds: binding.selectedSkillRoadmapIds } : {}),
          ...(record(binding.compositionDraft) ? { compositionDraft: binding.compositionDraft } : {}),
          ...(record(binding.backupConsent) ? { backupConsent: binding.backupConsent } : {}),
          ...(binding.append ? { append: binding.append } : {}),
          ...(binding.compositionChild ? { compositionChild: binding.compositionChild } : {}),
          ...(binding.compositionOriginTurnId ? { compositionOriginTurnId: binding.compositionOriginTurnId } : {}),
          ...(binding.compositionSelection ? { compositionSelection: binding.compositionSelection } : {}),
          ...(binding.compositionSelectionRequest ? { compositionSelectionRequest: binding.compositionSelectionRequest } : {}),
        } }),
      } });
    }, { timeout: 15_000 });
  }

  async loadComposition(actor: TaskActor, conversationId: string, turnId: string): Promise<AgentCompositionV1 | undefined> {
    validRole(actor);
    if (!UUID_PATTERN.test(conversationId) || !UUID_PATTERN.test(turnId)) throw operatorError('INVALID_INPUT', 400);
    await this.reconcileOperatorCompositionChild(actor, conversationId, turnId);
    await this.reconcileNativeCloneCompositionAction(actor, conversationId, turnId);
    const turn = await this.prisma.learningCompanionTurn.findFirst({ where: { id: turnId, conversationId, ownerId: actor.userId } });
    return turn ? storedComposition(turn.result) : undefined;
  }

  private async reconcileOperatorCompositionChild(actor: TaskActor, conversationId: string, turnId: string): Promise<AgentCompositionV1 | undefined> {
    const snapshot = await this.prisma.learningCompanionTurn.findFirst({ where: { id: turnId, conversationId, ownerId: actor.userId } });
    const composition = snapshot ? storedComposition(snapshot.result) : undefined;
    const locator = snapshot ? readCompanionRecoveryLocator(snapshot.usageJournal) : undefined;
    if (!snapshot || !locator?.childTaskId || locator.originTurnId !== turnId || !this.operatorTasks) return composition;
    const expectedTurnRevision = snapshot.revision;
    let child: Awaited<ReturnType<OperatorTaskService['get']>>;
    let usage: Awaited<ReturnType<OperatorTaskService['getCompositionUsage']>>;
    let operation: LearningOperatorOperation | null = null;
    let readback: import('@lms/types').OwnerReadbackResult | undefined;
    try {
      child = await this.operatorTasks.get(actor, locator.childTaskId);
      usage = await this.operatorTasks.getCompositionUsage(actor, child.id, turnId);
      if (child.ownerId !== actor.userId || usage.taskId !== locator.childTaskId || usage.parentTurnId !== turnId
        || usage.stepId !== 'prepare') throw operatorError('INTEGRITY_FAILURE', 500);
      if (child.currentOperationId) operation = await this.prisma.learningOperatorOperation.findFirst({ where: {
        id: child.currentOperationId, taskId: child.id, ownerId: actor.userId,
      } });
    } catch { return composition; }
    if (operation && this.contexts?.owner && ['COMMITTED', 'APPLYING', 'UNKNOWN'].includes(operation.status)) {
      try { readback = await this.contexts.owner.readback({ traceId: actor.traceId }, child.id, operation.commandId); }
      catch { /* Owner uncertainty does not discard the child's durable usage. */ }
    }
    const committed = readback && ['COMPLETE', 'APPLIED_THEN_CHANGED', 'APPLIED_THEN_LEARNING_CHANGED'].includes(readback.kind);
    if (committed && readback && operation?.planId && readback.planId !== operation.planId) return composition;
    let state: AgentCompositionV1['status'] = child.status === 'WAITING_CONFIRMATION' ? 'WAITING_CONFIRMATION'
      : child.status === 'WAITING_INPUT' ? 'WAITING_INPUT'
        : child.status === 'CANCELLED' ? 'CANCELLED' : child.status === 'EXPIRED' ? 'EXPIRED'
          : child.status === 'FAILED' ? 'FAILED' : ['APPLY_QUEUED', 'VERIFYING'].includes(child.status) ? 'VERIFYING'
            : child.status === 'PARTIAL' || child.status === 'COMPLETED' ? 'UNKNOWN' : 'RUNNING';
    if (readback?.kind === 'COMPLETE') state = 'COMPLETED';
    else if (committed) state = 'PARTIAL';
    else if (readback) state = 'UNKNOWN';
    else if (operation && ['COMMITTED', 'APPLYING', 'UNKNOWN'].includes(operation.status)) state = 'UNKNOWN';
    return this.prisma.$transaction(async tx => {
      const conversation = await this.lockConversation(tx, conversationId);
      const turn = await lockCompanionTurn(tx, turnId);
      const current = storedComposition(turn.result);
      const currentLocator = readCompanionRecoveryLocator(turn.usageJournal);
      if (conversation.ownerId !== actor.userId || turn.ownerId !== actor.userId || turn.conversationId !== conversationId
        || turn.revision !== expectedTurnRevision || current?.revision !== composition?.revision
        || serviceBodyHash(currentLocator ?? null) !== serviceBodyHash(locator)) return current;
      const currentChild = await tx.learningOperatorTask.findFirst({ where: { id: child.id, ownerId: actor.userId } });
      if (!currentChild || currentChild.taskRevision !== child.taskRevision || currentChild.currentOperationId !== child.currentOperationId
        || currentChild.status !== child.status) return current;
      if (operation) {
        const currentOperation = await tx.learningOperatorOperation.findFirst({ where: { id: operation.id, taskId: child.id, ownerId: actor.userId } });
        if (!currentOperation || currentOperation.commandId !== operation.commandId || currentOperation.proposalRevision !== operation.proposalRevision
          || currentOperation.recipeHash !== operation.recipeHash || currentOperation.effectiveHash !== operation.effectiveHash
          || currentOperation.status !== operation.status) return current;
      }
      const nextJournal = operation && ['APPLYING', 'UNKNOWN', 'COMMITTED'].includes(operation.status)
        ? attachCompanionRecoveryLocator(record(turn.usageJournal) ? turn.usageJournal : {}, {
        ...locator, operationId: operation.id, commandId: operation.commandId, ...(operation.receiptKey ? { receiptKey: operation.receiptKey } : {}),
      }) : turn.usageJournal;
      if (!current) {
        if (serviceBodyHash(nextJournal) !== serviceBodyHash(turn.usageJournal) || committed && turn.status === 'UNKNOWN') {
          await tx.learningCompanionTurn.updateMany({ where: { id: turn.id, ownerId: actor.userId, revision: expectedTurnRevision },
            data: { usageJournal: operatorJson(nextJournal), ...(committed ? { status: 'COMPLETED', reason: null } : {}), revision: { increment: 1 } } });
        }
        return undefined;
      }
      const merged = reconcileCompositionChildUsage(current, usage);
      if (!merged) state = 'PARTIAL';
      if (!committed && ['COMPLETED', 'CANCELLED', 'EXPIRED', 'FAILED'].includes(current.status)) state = current.status;
      const progress = merged ?? current;
      const next = agentCompositionV1Schema.parse({ ...progress, status: state, steps: progress.steps.map(step => {
        if (step.id === 'prepare') return { ...step, state: operation ? 'COMPLETED' : state };
        if (step.id === 'confirm') return { ...step, state: committed ? 'COMPLETED' : state === 'WAITING_CONFIRMATION' ? state : step.state };
        if (step.id === 'verify' || step.id === 'report') return { ...step, state: committed ? state : step.state };
        return step;
      }) });
      if (serviceBodyHash({ ...next, revision: 0 }) === serviceBodyHash({ ...current, revision: 0 })
        && serviceBodyHash(nextJournal) === serviceBodyHash(turn.usageJournal)) return current;
      next.revision = Math.max(next.revision, current.revision + 1);
      await tx.learningCompanionTurn.updateMany({ where: { id: turn.id, ownerId: actor.userId, revision: expectedTurnRevision }, data: {
        result: operatorJson({ ...(record(turn.result) ? turn.result : {}), composition: next }),
        usageJournal: operatorJson(nextJournal), revision: { increment: 1 },
      } });
      return next;
    }, { timeout: 15_000 });
  }

  private async beginComposition(lease: CompanionLease, conversationRevision: number, requestId: string): Promise<AgentCompositionV1> {
    return this.prisma.$transaction(async (tx) => {
      await operatorAdmissionLock(tx);
      const turn = await lockCompanionTurn(tx, lease.turnId);
      assertCompanionLease(turn, lease);
      const existing = storedComposition(turn.result);
      if (existing) {
        if (existing.status !== 'RUNNING') return existing;
        const now = Date.now();
        const settled = settleCompositionActiveSegment(existing, now);
        const resumed = settled ? startCompositionActiveSegment(settled, now)
          : agentCompositionV1Schema.parse({ ...existing, revision: existing.revision + 1, status: 'PARTIAL', activeStartedAt: undefined,
            budget: { ...existing.budget, activeUsedMs: 120_000 } });
        if (resumed === existing) return existing;
        await tx.learningCompanionTurn.update({ where: { id: turn.id }, data: {
          result: operatorJson({ ...(record(turn.result) ? turn.result : {}), composition: resumed }), revision: { increment: 1 },
        } });
        return resumed;
      }
      const created = createAgentComposition({ conversationId: lease.conversationId, turnId: lease.turnId, conversationRevision });
      const reserved = reserveCompositionGeneration(created, { turnId: lease.turnId, requestId, phase: 'DECIDE' });
      if (!reserved) throw operatorError('QUOTA_EXCEEDED', 429);
      await tx.learningCompanionTurn.update({ where: { id: turn.id }, data: {
        result: operatorJson({ ...(record(turn.result) ? turn.result : {}), composition: reserved }), revision: { increment: 1 },
      } });
      return reserved;
    }, { timeout: 15_000 });
  }

  private async advanceComposition(lease: CompanionLease, expectedRevision: number, next: AgentCompositionV1): Promise<boolean> {
    return this.prisma.$transaction(async (tx) => {
      await operatorAdmissionLock(tx);
      const turn = await lockCompanionTurn(tx, lease.turnId);
      assertCompanionLease(turn, lease);
      const current = storedComposition(turn.result);
      if (!current || current.revision !== expectedRevision || next.revision !== expectedRevision + 1) return false;
      const updated = await tx.learningCompanionTurn.updateMany({ where: { id: turn.id, ownerId: lease.ownerId,
        conversationId: lease.conversationId, writerGeneration: lease.writerGeneration, leaseToken: lease.leaseToken,
        workerSlot: lease.workerSlot, status: 'RUNNING' }, data: {
        result: operatorJson({ ...(record(turn.result) ? turn.result : {}), composition: next }), revision: { increment: 1 },
      } });
      return updated.count === 1;
    }, { timeout: 15_000 });
  }

  private async lockCompositionTarget(tx: PrismaTypes.TransactionClient, lease: CompanionLease): Promise<CompositionTarget> {
    const followup = await lockCompanionTurn(tx, lease.turnId);
    assertCompanionLease(followup, lease);
    const input = record(followup.input) ? followup.input : {};
    if (!Object.hasOwn(input, 'compositionRef')) {
      return { followup, origin: followup, composition: storedComposition(followup.result), linked: false };
    }
    const ref = companionCompositionRefV1Schema.safeParse(input.compositionRef);
    if (!ref.success || ref.data.turnId === followup.id) throw operatorError('STALE_TASK');
    const conversation = await this.lockConversation(tx, lease.conversationId);
    if (conversation.ownerId !== lease.ownerId || conversation.status !== 'ACTIVE' || conversation.payloadExpiresAt <= new Date()) {
      throw operatorError('STALE_TASK');
    }
    const origin = await lockCompanionTurn(tx, ref.data.turnId);
    const composition = storedComposition(origin.result);
    const stored = storedAnswerEnvelope(origin.result);
    const readView = stored?.readState?.readView ?? stored?.readView;
    if (origin.id !== ref.data.turnId || origin.ownerId !== lease.ownerId || origin.conversationId !== lease.conversationId
      || origin.status !== 'COMPLETED' || origin.payloadExpiresAt <= new Date() || !record(origin.result) || !composition
      || composition.id !== origin.id || composition.origin.turnId !== origin.id || composition.origin.conversationId !== lease.conversationId
      || composition.revision !== ref.data.revision || composition.status !== 'WAITING_INPUT' || composition.selection || composition.selectionReceipt
      || !readView || !composition.displayedSetFingerprint
      || composition.displayedSetFingerprint !== displayedCompositionFingerprint(readView)) throw operatorError('STALE_TASK');
    return { followup, origin, composition, linked: true, ref: ref.data };
  }

  private async persistCompositionTarget(tx: PrismaTypes.TransactionClient, lease: CompanionLease,
    target: CompositionTarget, next: AgentCompositionV1): Promise<void> {
    const current = target.composition;
    if (!current || next === current) return;
    if (next.id !== current.id || next.revision <= current.revision) throw operatorError('INTEGRITY_FAILURE');
    const where = target.linked ? { id: target.origin.id, ownerId: lease.ownerId, conversationId: lease.conversationId,
      status: 'COMPLETED', revision: target.origin.revision }
      : { id: target.origin.id, ownerId: lease.ownerId, conversationId: lease.conversationId, writerGeneration: lease.writerGeneration,
        leaseToken: lease.leaseToken, workerSlot: lease.workerSlot, status: 'RUNNING', revision: target.origin.revision };
    const changedOrigin = await tx.learningCompanionTurn.updateMany({ where, data: {
      result: operatorJson({ ...(record(target.origin.result) ? target.origin.result : {}), composition: next }), revision: { increment: 1 },
    } });
    if (!changedOrigin.count) throw operatorError('STALE_TASK');
    if (!target.linked) return;
    const input = record(target.followup.input) ? target.followup.input : {};
    const currentRef = companionCompositionRefV1Schema.safeParse(input.compositionRef);
    if (!currentRef.success || currentRef.data.turnId !== current.id || currentRef.data.revision !== target.ref?.revision) {
      throw operatorError('STALE_TASK');
    }
    const changedFollowup = await tx.learningCompanionTurn.updateMany({ where: { id: target.followup.id, ownerId: lease.ownerId,
      conversationId: lease.conversationId, writerGeneration: lease.writerGeneration, leaseToken: lease.leaseToken,
      workerSlot: lease.workerSlot, status: 'RUNNING', revision: target.followup.revision }, data: {
      input: operatorJson({ ...input, compositionRef: { turnId: current.id, revision: next.revision } }), revision: { increment: 1 },
    } });
    if (!changedFollowup.count) throw operatorError('STALE_TASK');
    await tx.learningCompanionConversation.update({ where: { id: lease.conversationId }, data: { revision: { increment: 1 } } });
  }

  private async reserveCompositionGenerationForTurn(lease: CompanionLease,
    ref: Pick<AgentCompositionV1['requestRefs'][number], 'turnId' | 'requestId' | 'phase'>): Promise<AgentCompositionV1 | null | undefined> {
    return this.prisma.$transaction(async (tx) => {
      await operatorAdmissionLock(tx);
      const target = await this.lockCompositionTarget(tx, lease);
      const composition = target.composition;
      if (!composition) return undefined;
      const next = reserveCompositionGeneration(composition, ref);
      if (!next) return null;
      if (next === composition) return composition;
      await this.persistCompositionTarget(tx, lease, target, next);
      return next;
    }, { timeout: 15_000 });
  }

  private async reserveCompositionToolForTurn(lease: CompanionLease, callId: string, isOwnerRead: boolean,
    rejectPreviouslyReserved = false): Promise<boolean> {
    return this.prisma.$transaction(async (tx) => {
      await operatorAdmissionLock(tx);
      const target = await this.lockCompositionTarget(tx, lease);
      const composition = target.composition;
      if (!composition) return true;
      if (rejectPreviouslyReserved && composition.toolCallIds.includes(callId)) throw operatorError('STALE_TASK');
      const next = reserveCompositionToolCall(composition, callId, isOwnerRead);
      if (!next) return false;
      const withRead = isOwnerRead ? next : reserveCompositionReadInitiation(next, callId);
      if (!withRead) return false;
      if (withRead !== composition) await this.persistCompositionTarget(tx, lease, target, withRead);
      return true;
    }, { timeout: 15_000 });
  }

  private async reserveCompositionReadForTurn(lease: CompanionLease, readId: string): Promise<boolean> {
    return this.prisma.$transaction(async (tx) => {
      await operatorAdmissionLock(tx);
      const target = await this.lockCompositionTarget(tx, lease);
      const composition = target.composition;
      if (!composition) return true;
      const next = reserveCompositionReadInitiation(composition, readId);
      if (!next) return false;
      if (next === composition) return true;
      await this.persistCompositionTarget(tx, lease, target, next);
      return true;
    }, { timeout: 15_000 });
  }

  private async reserveCompositionSelectionRead(actor: TaskActor, conversationId: string, request: SelectComposedActionV1,
    requestHash: string) {
    return this.prisma.$transaction(async (tx) => {
      await operatorAdmissionLock(tx);
      const conversation = await this.lockConversation(tx, conversationId);
      if (conversation.ownerId !== actor.userId || conversation.status !== 'ACTIVE' || conversation.payloadExpiresAt <= new Date()) {
        throw operatorError('NOT_FOUND', 404);
      }
      const origin = await lockCompanionTurn(tx, request.selection.originTurnId);
      if (origin.ownerId !== actor.userId || origin.conversationId !== conversationId || origin.status !== 'COMPLETED'
        || origin.payloadExpiresAt <= new Date() || !record(origin.result)) throw operatorError('NOT_FOUND', 404);
      const composition = storedComposition(origin.result);
      const stored = storedAnswerEnvelope(origin.result);
      const readView = stored?.readState?.readView ?? stored?.readView;
      if (!composition || !readView) throw operatorError('STALE_TASK');
      const priorReceipt = composition.selectionReceipt;
      if (priorReceipt?.phase === 'SELECTED') {
        if (priorReceipt.requestId !== request.requestId || priorReceipt.requestHash !== requestHash) throw operatorError('REQUEST_MISMATCH');
        return { conversation, origin, composition, readView, repeated: true };
      }
      if (priorReceipt && (priorReceipt.requestId !== request.requestId || priorReceipt.requestHash !== requestHash)) throw operatorError('BUSY', 409);
      if (!priorReceipt && composition.activeStartedAt !== undefined) throw operatorError('BUSY', 409);
      if (priorReceipt?.phase === 'VALIDATED') return { conversation, origin, composition, readView, repeated: true };
      if (!priorReceipt && (conversation.revision !== request.expectedRevision || origin.revision !== request.selection.expectedTurnRevision
        || composition.revision !== request.selection.compositionRevision)) throw operatorError('STALE_TASK');
      if (priorReceipt && conversation.revision < request.expectedRevision) throw operatorError('STALE_TASK');
      if (!resolveCompositionSelection(composition, readView, request.selection)) {
        if (!priorReceipt) throw operatorError('STALE_TASK');
        // A prior reserved READ advances the composition revision. Validate its immutable origin/display tuple directly.
        if (composition.id !== request.selection.originTurnId || composition.displayedSetFingerprint !== request.selection.displayedSetFingerprint
          || displayedCompositionFingerprint(readView) !== request.selection.displayedSetFingerprint) throw operatorError('STALE_TASK');
      }
      const callId = priorReceipt ? randomUUID() : request.requestId;
      const active = startCompositionActiveSegment(composition);
      const reserved = reserveCompositionToolCall(active, callId, true);
      if (!reserved) throw operatorError('QUOTA_EXCEEDED', 429);
      const nextComposition = agentCompositionV1Schema.parse({ ...reserved, revision: reserved.revision + 1,
        selectionReceipt: { requestId: request.requestId, requestHash, phase: 'REVALIDATING' } });
      const nextResult = { ...origin.result, composition: nextComposition };
      await tx.learningCompanionTurn.update({ where: { id: origin.id }, data: {
        result: operatorJson(nextResult), revision: { increment: 1 },
      } });
      const updatedConversation = await tx.learningCompanionConversation.update({ where: { id: conversationId }, data: { revision: { increment: 1 } } });
      return { conversation: updatedConversation, origin: { ...origin, result: nextResult, revision: origin.revision + 1 },
        composition: nextComposition, readView, repeated: false };
    }, { timeout: 15_000 });
  }

  private async markComposedSelectionValidated(actor: TaskActor, conversationId: string, request: SelectComposedActionV1,
    requestHash: string, reservation: { conversation: LearningCompanionConversation; origin: LearningCompanionTurn;
      composition: AgentCompositionV1; readView: CompanionReadViewV1; repeated: boolean }) {
    return this.prisma.$transaction(async (tx) => {
      await operatorAdmissionLock(tx);
      const conversation = await this.lockConversation(tx, conversationId);
      const origin = await lockCompanionTurn(tx, request.selection.originTurnId);
      const composition = storedComposition(origin.result);
      if (conversation.ownerId !== actor.userId || conversation.status !== 'ACTIVE' || conversation.revision !== reservation.conversation.revision
        || conversation.payloadExpiresAt <= new Date() || origin.ownerId !== actor.userId || origin.conversationId !== conversationId
        || origin.status !== 'COMPLETED' || origin.payloadExpiresAt <= new Date() || origin.revision !== reservation.origin.revision
        || !record(origin.result) || !composition || composition.revision !== reservation.composition.revision
        || composition.selectionReceipt?.phase !== 'REVALIDATING' || composition.selectionReceipt.requestId !== request.requestId
        || composition.selectionReceipt.requestHash !== requestHash) throw operatorError('STALE_TASK');
      const nextComposition = agentCompositionV1Schema.parse({ ...composition, revision: composition.revision + 1,
        selectionReceipt: { requestId: request.requestId, requestHash, phase: 'VALIDATED' } });
      const nextResult = { ...origin.result, composition: nextComposition };
      await tx.learningCompanionTurn.update({ where: { id: origin.id }, data: {
        result: operatorJson(nextResult), revision: { increment: 1 },
      } });
      const nextConversation = await tx.learningCompanionConversation.update({ where: { id: conversationId }, data: { revision: { increment: 1 } } });
      return { conversation: nextConversation, origin: { ...origin, result: nextResult, revision: origin.revision + 1 },
        composition: nextComposition, readView: reservation.readView, repeated: false };
    }, { timeout: 15_000 });
  }

  private async verifySelectedCompositionReplay(actor: TaskActor, conversationId: string, request: SelectComposedActionV1, requestHash: string) {
    return this.prisma.$transaction(async (tx) => {
      await operatorAdmissionLock(tx);
      const conversation = await this.lockConversation(tx, conversationId);
      const origin = await lockCompanionTurn(tx, request.selection.originTurnId);
      const composition = storedComposition(origin.result);
      if (conversation.ownerId !== actor.userId || conversation.status !== 'ACTIVE' || conversation.payloadExpiresAt <= new Date()
        || origin.ownerId !== actor.userId || origin.conversationId !== conversationId || origin.status !== 'COMPLETED'
        || origin.payloadExpiresAt <= new Date() || !composition || composition.selectionReceipt?.phase !== 'SELECTED'
        || composition.selectionReceipt.requestId !== request.requestId || composition.selectionReceipt.requestHash !== requestHash
        || !composition.selection || composition.selection.operation !== request.operation
        || composition.selection.ref.kind !== request.selection.ref.kind || composition.selection.ref.id !== request.selection.ref.id) {
        throw operatorError('RECOVERY_UNAVAILABLE');
      }
      return composition;
    }, { timeout: 15_000 });
  }

  private async pauseComposedSelectionRetry(actor: TaskActor, conversationId: string, request: SelectComposedActionV1,
    requestHash: string, reservation: { conversation: LearningCompanionConversation; origin: LearningCompanionTurn;
      composition: AgentCompositionV1 }) {
    await this.prisma.$transaction(async (tx) => {
      await operatorAdmissionLock(tx);
      const conversation = await this.lockConversation(tx, conversationId);
      const origin = await lockCompanionTurn(tx, request.selection.originTurnId);
      const composition = storedComposition(origin.result);
      if (conversation.ownerId !== actor.userId || conversation.status !== 'ACTIVE' || conversation.revision !== reservation.conversation.revision
        || origin.ownerId !== actor.userId || origin.conversationId !== conversationId || origin.status !== 'COMPLETED'
        || origin.revision !== reservation.origin.revision || !record(origin.result) || !composition || composition.revision !== reservation.composition.revision
        || composition.selectionReceipt?.phase !== 'REVALIDATING' || composition.selectionReceipt.requestId !== request.requestId
        || composition.selectionReceipt.requestHash !== requestHash) return;
      const settled = settleCompositionActiveSegment(composition);
      const next = settled ?? terminalizeCompositionSelection(agentCompositionV1Schema.parse({ ...composition, activeStartedAt: undefined,
        budget: { ...composition.budget, activeUsedMs: 120_000 } }));
      const result = { ...origin.result, composition: next };
      await tx.learningCompanionTurn.update({ where: { id: origin.id }, data: {
        result: operatorJson(result), revision: { increment: 1 },
      } });
      await tx.learningCompanionConversation.update({ where: { id: conversation.id }, data: { revision: { increment: 1 } } });
    }, { timeout: 15_000 });
  }

  private async terminalizeStaleComposedSelection(actor: TaskActor, conversationId: string, request: SelectComposedActionV1,
    requestHash: string, reservation: { conversation: LearningCompanionConversation; origin: LearningCompanionTurn;
      composition: AgentCompositionV1 }) {
    await this.prisma.$transaction(async (tx) => {
      await operatorAdmissionLock(tx);
      const conversation = await this.lockConversation(tx, conversationId);
      const origin = await lockCompanionTurn(tx, request.selection.originTurnId);
      const composition = storedComposition(origin.result);
      if (conversation.ownerId !== actor.userId || conversation.status !== 'ACTIVE' || conversation.revision !== reservation.conversation.revision
        || origin.ownerId !== actor.userId || origin.conversationId !== conversationId || origin.status !== 'COMPLETED'
        || origin.revision !== reservation.origin.revision || !record(origin.result) || !composition || composition.revision !== reservation.composition.revision
        || composition.selectionReceipt?.phase !== 'REVALIDATING' || composition.selectionReceipt.requestId !== request.requestId
        || composition.selectionReceipt.requestHash !== requestHash) return;
      const settled = settleCompositionActiveSegment(composition);
      const base = settled ?? agentCompositionV1Schema.parse({ ...composition, activeStartedAt: undefined,
        budget: { ...composition.budget, activeUsedMs: 120_000 } });
      const next = terminalizeCompositionSelection(base);
      await tx.learningCompanionTurn.update({ where: { id: origin.id }, data: {
        result: operatorJson({ ...origin.result, composition: next }), revision: { increment: 1 },
      } });
      await tx.learningCompanionConversation.update({ where: { id: conversation.id }, data: { revision: { increment: 1 } } });
    }, { timeout: 15_000 });
  }

  private async revalidateComposedRead(composition: AgentCompositionV1, readView: CompanionReadViewV1,
    result: unknown): Promise<'CURRENT' | 'STALE' | 'UNAVAILABLE'> {
    const stored = storedAnswerEnvelope(result);
    const search = stored?.readState?.searches.find((entry) => entry.capability === readView.searchCapability);
    if (!search || search.capability !== 'search_public_roadmaps' || readView.searchCapability !== 'search_public_roadmaps') return 'STALE';
    const args = { ...search.args, ...(search.cursor ? { cursor: search.cursor } : {}) };
    let raw: unknown;
    try { raw = await this.publicPageReader(agentPublicRoadmapReadArgsV1Schema.parse(args)); }
    catch { return 'UNAVAILABLE'; }
    const parsed = agentReadPageV1Schema(agentRoadmapReadSummaryV1Schema).safeParse(raw);
    if (!parsed.success) return 'UNAVAILABLE';
    if (parsed.data.status === 'STALE') return 'STALE';
    if (parsed.data.status !== 'OK' && parsed.data.status !== 'NO_MATCH') return 'UNAVAILABLE';
    if (parsed.data.provenance.owner !== 'COURSE' || parsed.data.provenance.exportDisposition !== 'GENERAL') return 'UNAVAILABLE';
    const baseArgs = { ...search.args };
    const fingerprint = serviceBodyHash({ capability: search.capability, args: baseArgs,
      sourceFingerprint: parsed.data.provenance.revisionOrFingerprint });
    const page = parsed.data;
    const candidates = page.status === 'OK' ? page.data : [];
    const nextCursor = page.status === 'OK' ? page.nextCursor : undefined;
    const complete = page.status === 'NO_MATCH' || page.complete;
    return composition.displayedSetFingerprint === displayedCompositionFingerprint(readView)
      && fingerprint === readView.queryFingerprint && JSON.stringify(candidates) === JSON.stringify(readView.candidates)
      && nextCursor === readView.nextCursor && complete === readView.complete ? 'CURRENT' : 'STALE';
  }

  private async commitComposedSelection(tx: PrismaTypes.TransactionClient, origin: LearningCompanionTurn,
    composition: AgentCompositionV1, requestHash: string,
    selection: NonNullable<AgentCompositionV1['selection']>, lane: ComposedSelectionContext['lane'], childTaskId?: string) {
    const prior = composition.selectionReceipt;
    if (composition.selection) {
      if (prior?.requestHash !== requestHash) throw operatorError('REQUEST_MISMATCH');
      return composition;
    }
    if (!prior || !['VALIDATED', 'REVALIDATING'].includes(prior.phase) || prior.requestHash !== requestHash) throw operatorError('STALE_TASK');
    const settled = settleCompositionActiveSegment(composition);
    if (!settled) throw operatorError('QUOTA_EXCEEDED', 429);
    const nextComposition = agentCompositionV1Schema.parse({ ...settled, revision: settled.revision + 1,
      status: lane === 'NATIVE_CLONE' ? 'WAITING_CONFIRMATION' : 'RUNNING', selection,
      selectionReceipt: { ...prior, phase: 'SELECTED' },
      steps: composition.steps.map((step) => step.id === 'choose' ? { ...step, state: 'COMPLETED',
        selectedRefs: [selection.ref] }
        : step.id === 'prepare' ? { ...step, state: lane === 'NATIVE_CLONE' ? 'WAITING_CONFIRMATION' : 'RUNNING',
          selectedRefs: [selection.ref] }
          : step.id === 'confirm' ? { ...step, state: 'WAITING_CONFIRMATION', selectedRefs: [selection.ref] } : step) });
    const locator = attachCompanionRecoveryLocator(record(origin.usageJournal) ? origin.usageJournal : {}, {
      version: 1, originTurnId: origin.id,
      ...(lane === 'NATIVE_CLONE' ? { nativeCloneTurnId: origin.id } : childTaskId ? { childTaskId } : {}),
    });
    await tx.learningCompanionTurn.update({ where: { id: origin.id }, data: {
      result: operatorJson({ ...(record(origin.result) ? origin.result : {}), composition: nextComposition }),
      usageJournal: operatorJson(locator), revision: { increment: 1 },
    } });
    return nextComposition;
  }

  private async commitNativeComposedSelection(actor: TaskActor, conversationId: string, request: SelectComposedActionV1,
    requestHash: string, reservation: { conversation: LearningCompanionConversation; origin: LearningCompanionTurn;
      composition: AgentCompositionV1; readView: CompanionReadViewV1 }) {
    return this.prisma.$transaction(async (tx) => {
      await operatorAdmissionLock(tx);
      const conversation = await this.lockConversation(tx, conversationId);
      const origin = await lockCompanionTurn(tx, request.selection.originTurnId);
      if (conversation.ownerId !== actor.userId || conversation.status !== 'ACTIVE' || conversation.revision !== reservation.conversation.revision
        || origin.ownerId !== actor.userId || origin.conversationId !== conversationId || origin.revision !== reservation.origin.revision
        || origin.status !== 'COMPLETED' || !record(origin.result)) throw operatorError('STALE_TASK');
      const composition = storedComposition(origin.result);
      const stored = storedAnswerEnvelope(origin.result);
      const readView = stored?.readState?.readView ?? stored?.readView;
      if (!composition || composition.revision !== reservation.composition.revision || !readView
        || displayedCompositionFingerprint(readView) !== request.selection.displayedSetFingerprint
        || !resolveCompositionSelection({ ...composition, revision: request.selection.compositionRevision }, readView, request.selection)) {
        throw operatorError('STALE_TASK');
      }
      const candidate = resolveCompositionSelection({ ...composition, revision: request.selection.compositionRevision }, readView, request.selection)?.candidate;
      if (!candidate || request.operation !== 'CLONE' || candidate.type !== 'PUBLIC_ROADMAP') throw operatorError('OUTSIDE_SCOPE', 403);
      const selected = { operation: 'CLONE' as const, ref: request.selection.ref, sourceFingerprint: serviceBodyHash(candidate) };
      const nextComposition = await this.commitComposedSelection(tx, origin, composition, requestHash, selected, 'NATIVE_CLONE');
      const nextConversation = await tx.learningCompanionConversation.update({ where: { id: conversationId }, data: { revision: { increment: 1 } } });
      return { composition: nextComposition, conversation: nextConversation };
    }, { timeout: 15_000 });
  }

  async selectComposedAction(actor: TaskActor, conversationId: string, input: SelectComposedActionV1): Promise<SelectComposedActionResultV1> {
    validRole(actor);
    if (browserLiveSession()) throw operatorError('OUTSIDE_SCOPE', 403);
    if (!UUID_PATTERN.test(conversationId)) throw operatorError('INVALID_INPUT', 400);
    const parsed = selectComposedActionV1Schema.safeParse(input);
    if (!parsed.success) throw operatorError('INVALID_INPUT', 400);
    const request = parsed.data;
    const requestHash = personalFingerprint({ actorId: actor.userId, conversationId, request });
    const current = await this.prisma.learningCompanionTurn.findFirst({ where: {
      id: request.selection.originTurnId, conversationId, ownerId: actor.userId }, include: { conversation: true } });
    const initialComposition = current && storedComposition(current.result);
    const initialStored = current && storedAnswerEnvelope(current.result);
    const initialReadView = initialStored?.readState?.readView ?? initialStored?.readView;
    if (!current || !initialComposition || !initialReadView || current.status !== 'COMPLETED'
      || current.payloadExpiresAt <= new Date() || current.conversation.status !== 'ACTIVE'
      || current.conversation.payloadExpiresAt <= new Date()) throw operatorError('NOT_FOUND', 404);
    if (['UNKNOWN', 'PARTIAL', 'CANCELLED', 'EXPIRED'].includes(initialComposition.status)) throw operatorError('RECOVERY_UNAVAILABLE');
    if (initialComposition.selectionReceipt?.phase !== 'SELECTED') {
      if (request.operation === 'CREATE') throw operatorError('UNAVAILABLE', 503);
      let reservation = await this.reserveCompositionSelectionRead(actor, conversationId, request, requestHash);
      if (reservation.composition.selectionReceipt?.phase === 'REVALIDATING') {
        const revalidated = await this.revalidateComposedRead(reservation.composition, reservation.readView, reservation.origin.result);
        if (revalidated === 'UNAVAILABLE') throw operatorError('UNAVAILABLE', 503);
        if (revalidated === 'STALE') throw operatorError('STALE_TASK');
        reservation = await this.markComposedSelectionValidated(actor, conversationId, request, requestHash, reservation);
      }
      if (reservation.composition.selectionReceipt?.phase === 'VALIDATED') {
        if (request.operation === 'APPEND') {
          const committed = await this.commitComposedAppendSelection(actor, conversationId, request, requestHash, reservation);
          const actionTurn = await this.prisma.learningCompanionTurn.findUnique({
            where: { ownerId_requestId: { ownerId: actor.userId, requestId: request.requestId } },
          });
          if (!actionTurn) throw operatorError('RECOVERY_UNAVAILABLE');
          const prepared = this.actionAdmissionDescriptor(actor.userId, conversationId, actionTurn);
          const { append: _append, ...composedPrepared } = prepared;
          return selectComposedActionResultV1Schema.parse({ composition: compositionProgress(committed),
            action: { lane: 'OPERATOR', prepared: composedPrepared } });
        }
        const committed = await this.commitNativeComposedSelection(actor, conversationId, request, requestHash, reservation);
        return selectComposedActionResultV1Schema.parse({
          composition: compositionProgress(committed.composition),
          action: {
            lane: 'NATIVE_CLONE',
            originatingTurnId: committed.composition.id,
            sourceRoadmapId: committed.composition.selection!.ref.id,
            sourceFingerprint: committed.composition.selection!.sourceFingerprint,
          },
        });
      }
    }
    if (initialComposition.selectionReceipt?.requestId !== request.requestId
      || initialComposition.selectionReceipt?.requestHash !== requestHash || !initialComposition.selection
      || initialComposition.selection.operation !== request.operation
      || initialComposition.selection.ref.kind !== request.selection.ref.kind
      || initialComposition.selection.ref.id !== request.selection.ref.id
      || serviceBodyHash(initialComposition.selection.destination ?? null) !== serviceBodyHash(request.destination ?? null)) throw operatorError('REQUEST_MISMATCH');
    const selectedComposition = await this.verifySelectedCompositionReplay(actor, conversationId, request, requestHash);
    if (request.operation === 'CLONE') return selectComposedActionResultV1Schema.parse({
      composition: compositionProgress(selectedComposition), action: { lane: 'NATIVE_CLONE', originatingTurnId: selectedComposition.id,
        sourceRoadmapId: selectedComposition.selection!.ref.id, sourceFingerprint: selectedComposition.selection!.sourceFingerprint },
    });
    const actionTurn = await this.prisma.learningCompanionTurn.findUnique({
      where: { ownerId_requestId: { ownerId: actor.userId, requestId: request.requestId } },
    });
    if (!actionTurn) throw operatorError('RECOVERY_UNAVAILABLE');
    const prepared = this.actionAdmissionDescriptor(actor.userId, conversationId, actionTurn);
    const { append: _append, ...composedPrepared } = prepared;
    return selectComposedActionResultV1Schema.parse({ composition: compositionProgress(selectedComposition),
      action: { lane: 'OPERATOR', prepared: composedPrepared } });
  }
  private async commitComposedAppendSelection(actor: TaskActor, conversationId: string, request: SelectComposedActionV1,
    requestHash: string, reservation: { conversation: LearningCompanionConversation; origin: LearningCompanionTurn;
      composition: AgentCompositionV1; readView: CompanionReadViewV1 }) {
    if (request.operation !== 'APPEND' || !request.destination || request.selection.ref.kind !== 'SKILL_ROADMAP'
      || !this.contexts || !this.operatorTasks) throw operatorError('OUTSIDE_SCOPE', 403);
    const operatorTasks = this.operatorTasks;
    const operatorConsent = request.operatorConsent;
    if (!operatorConsent) throw operatorError('CONSENT_STALE');
    const destination = request.destination;
    const targetResolution = await this.contexts.resolveCompanionContexts(actor,
      [{ kind: 'MY_ROADMAP', id: destination.planId }], AbortSignal.timeout(8_000));
    const target = targetResolution.contexts.length === 1 && targetResolution.rejected.length === 0
      ? targetResolution.contexts[0] : undefined;
    if (!target || target.ref.kind !== 'MY_ROADMAP' || !target.readable
      || target.freshness.roadmapRevision !== destination.expectedRevision) throw operatorError('STALE_TASK');

    await this.assertAdmission(actor);
    await this.assertActive(actor);
    const policy = operatorTasks.policy;
    if (!policy.enabled || !isAgentPolicyEnabled(policy)) throw operatorError('UNAVAILABLE', 503);
    const expectedTermsVersion = policy.providerEnabled ? policy.provider?.termsVersion : policy.version;
    if (operatorConsent.profileVersion !== policy.profileVersion || operatorConsent.termsVersion !== expectedTermsVersion) {
      throw operatorError('CONSENT_STALE');
    }
    if (policy.providerEnabled !== false && policy.evaluationProfile?.mode !== 'DETERMINISTIC') {
      await this.assertProviderCapacity('operator-decision');
    }

    return this.prisma.$transaction(async (tx) => {
      await operatorAdmissionLock(tx);
      const conversation = await this.lockConversation(tx, conversationId);
      const origin = await lockCompanionTurn(tx, request.selection.originTurnId);
      const composition = storedComposition(origin.result);
      const stored = storedAnswerEnvelope(origin.result);
      const readView = stored?.readState?.readView ?? stored?.readView;
      if (conversation.ownerId !== actor.userId || conversation.status !== 'ACTIVE' || conversation.payloadExpiresAt <= new Date()
        || conversation.revision !== reservation.conversation.revision || origin.ownerId !== actor.userId
        || origin.conversationId !== conversationId || origin.status !== 'COMPLETED' || origin.payloadExpiresAt <= new Date()
        || origin.revision !== reservation.origin.revision || !composition || !readView
        || composition.revision !== reservation.composition.revision
        || composition.selectionReceipt?.phase !== 'VALIDATED' || composition.selectionReceipt.requestId !== request.requestId
        || composition.selectionReceipt.requestHash !== requestHash) throw operatorError('STALE_TASK');
      const resolved = resolveCompositionSelection({ ...composition, revision: request.selection.compositionRevision }, readView, request.selection);
      if (!resolved || resolved.candidate.type !== 'PUBLIC_ROADMAP' || resolved.candidate.kind !== 'SKILL_BASED') throw operatorError('STALE_TASK');
      if (conversation.consentScope !== COMPANION_SHARED_CONSENT_SCOPE
        || conversation.operatorConsentProfileVersion !== operatorConsent.profileVersion
        || conversation.operatorConsentTermsVersion !== operatorConsent.termsVersion) throw operatorError('CONSENT_STALE');
      const liveTurn = await tx.learningCompanionTurn.findFirst({
        where: { ownerId: actor.userId, status: { in: [...TURN_PAYLOAD_STATUSES] } }, select: { id: true },
      });
      if (liveTurn) throw operatorError('BUSY', 429);
      const skillRoadmapId = resolved.candidate.id;
      const append = { planId: destination.planId, expectedRevision: destination.expectedRevision, skillRoadmapId };
      const goal = maskOperatorGoal(`Add ${resolved.candidate.title} to My Roadmap`);
      const taskInput = { requestId: request.requestId, kind: 'GOAL_TO_SKILLS' as const, goal,
        consent: operatorConsent, append };
      const taskRequestHash = operatorRequestHash(taskInput);
      const admitted = await operatorTasks.assertAdmissionInTransaction?.(tx, actor, taskInput, Prisma.empty, new Date());
      const writerGeneration = admitted?.writerGeneration ?? await this.activeGeneration(tx);
      const selection = { operation: 'APPEND' as const, ref: request.selection.ref,
        sourceFingerprint: serviceBodyHash(resolved.candidate), destination };
      const nextComposition = await this.commitComposedSelection(tx, origin, composition, requestHash, selection, 'OPERATOR');
      const actionTurnId = randomUUID();
      const nextConversationRevision = conversation.revision + 1;
      const childBudget = compositionChildBudgetSchema.parse({ version: 1, parentTurnId: origin.id, stepId: 'prepare',
        compositionRevision: nextComposition.revision,
        remaining: {
          generationSlots: Math.max(0, 8 - nextComposition.budget.generationSlotsReserved),
          readSlots: Math.max(0, 8 - nextComposition.budget.readsUsed),
          toolSlots: Math.max(0, 12 - nextComposition.budget.toolsUsed),
          activeMs: Math.max(0, 120_000 - nextComposition.budget.activeUsedMs),
        } });
      await tx.learningCompanionTurn.create({ data: {
        id: actionTurnId, conversationId, ownerId: actor.userId, requestId: request.requestId,
        requestHash: personalFingerprint({ actorId: actor.userId, conversationId, request }),
        sequence: conversation.nextSequence, conversationRevision: nextConversationRevision, backgroundRevision: 1,
        status: 'COMPLETED', revision: 1, writerGeneration, dispatchState: 'NOT_SENT',
        payloadExpiresAt: conversation.payloadExpiresAt, metadataExpiresAt: conversation.metadataExpiresAt,
        input: operatorJson({ kind: 'ACTION_HANDOFF', goal, actionBinding: {
          phase: 'PREPARED', goal, requestHash: personalFingerprint({ actorId: actor.userId, conversationId, request }),
          operatorRequestId: request.requestId, taskRequestHash, expectedRevision: nextConversationRevision,
          operatorConsent, replayHash: requestHash, append, compositionChild: childBudget,
          compositionOriginTurnId: origin.id, compositionSelection: selection, compositionSelectionRequest: request,
        } }),
      } });
      await tx.learningCompanionConversation.update({ where: { id: conversationId }, data: {
        revision: { increment: 1 }, nextSequence: { increment: 1 },
      } });
      return nextComposition;
    }, { timeout: 15_000 });
  }
  private computeActionBindingFields(actorId: string, conversationId: string, request: CreateCompanionRoadmapActionRequest) {
    const maskedGoal = maskOperatorGoal(request.goal);
    const taskInput = {
      requestId: request.requestId,
      kind: 'GOAL_TO_SKILLS' as const,
      goal: request.goal,
      consent: request.operatorConsent,
      ...(request.selectedSkillRoadmapIds?.length ? { selectedSkillRoadmapIds: request.selectedSkillRoadmapIds } : {}),
      ...(request.compositionDraft ? { compositionDraft: request.compositionDraft } : {}),
      ...(request.backupConsent ? { backupConsent: request.backupConsent } : {}),
      ...(request.append ? { append: request.append } : {}),
    };
    const taskRequestHash = operatorRequestHash(taskInput);
    const replayHash = personalFingerprint({
      actorId,
      conversationId,
      request: {
        requestId: request.requestId,
        expectedRevision: request.expectedRevision,
        goal: maskedGoal,
        operatorConsent: request.operatorConsent,
        ...(request.selectedSkillRoadmapIds?.length ? { selectedSkillRoadmapIds: request.selectedSkillRoadmapIds } : {}),
        ...(request.compositionDraft ? { compositionDraft: request.compositionDraft } : {}),
        ...(request.append ? { append: request.append } : {}),
        ...(request.backupConsent ? { backupConsent: request.backupConsent } : {}),
      },
    });
    return { maskedGoal, taskInput, taskRequestHash, replayHash };
  }

  async prepareRoadmapAction(actor: TaskActor, conversationId: string, input: CreateCompanionRoadmapActionRequest | PrepareCompanionItemEditActionRequest,
    _internal?: { composition: ComposedSelectionContext }): Promise<PreparedCompanionActionAdmission> {
    validRole(actor);
    if (browserLiveSession()) throw operatorError('OUTSIDE_SCOPE', 403);
    if (!UUID_PATTERN.test(conversationId)) throw operatorError('INVALID_INPUT', 400);
    if ('action' in input && input.action === 'PREPARE_ITEM_EDIT') {
      return this.prepareItemEditRoadmapAction(actor, conversationId, input);
    }
    const parsed = createCompanionRoadmapActionRequestSchema.safeParse(input);
    if (!parsed.success) throw operatorError('INVALID_INPUT', 400);
    const request = parsed.data;
    const requestHash = personalFingerprint({ actorId: actor.userId, conversationId, request });
    const existing = await this.prisma.learningCompanionTurn.findUnique({
      where: { ownerId_requestId: { ownerId: actor.userId, requestId: request.requestId } },
    });
    if (existing) {
      if (existing.requestHash !== requestHash) throw operatorError('REQUEST_MISMATCH');
      if (!record(existing.input) || existing.input.kind !== 'ACTION_HANDOFF' || !record(existing.input.actionBinding)) {
        throw operatorError('RECOVERY_UNAVAILABLE');
      }
      // Check idempotency BEFORE conversation.revision so lost-ACK retries succeed even after revision incremented.
      return this.actionAdmissionDescriptor(actor.userId, conversationId, existing);
    }
    if (request.unifiedTurnId && (request.selectedSkillRoadmapIds || request.backupConsent)) throw operatorError('OUTSIDE_SCOPE', 403);
    await this.assertAdmission(actor);
    await this.assertActive(actor);
    if (!this.operatorTasks) throw operatorError('UNAVAILABLE', 503);
    const operatorPolicy = this.operatorTasks.policy;
    if (!operatorPolicy.enabled || !isAgentPolicyEnabled(operatorPolicy)) throw operatorError('UNAVAILABLE', 503);
    const expectedTermsVersion = operatorPolicy.providerEnabled ? operatorPolicy.provider?.termsVersion : operatorPolicy.version;
    if (request.operatorConsent.profileVersion !== operatorPolicy.profileVersion
      || request.operatorConsent.termsVersion !== expectedTermsVersion) {
      throw operatorError('CONSENT_STALE');
    }
    const unifiedProfile = request.unifiedTurnId ? await this.unified?.consentProfile(actor) : undefined;
    if (request.unifiedTurnId && !unifiedProfile) throw operatorError('UNAVAILABLE', 503);
    if (request.backupConsent) {
      const currentBackup = await (this.operatorTasks.getBackupConsentProfile?.() ?? this.provider.getBackupConsentProfile?.());
      if (!currentBackup || request.backupConsent.profileVersion !== currentBackup.profileVersion
        || request.backupConsent.termsVersion !== currentBackup.termsVersion) {
        throw operatorError('CONSENT_STALE');
      }
    }
    if (operatorPolicy.providerEnabled !== false && operatorPolicy.evaluationProfile?.mode !== 'DETERMINISTIC') {
      await this.assertProviderCapacity(
        'operator-decision',
        process.env.NEXEDU_INFERENCE_FALLBACK_ENABLED === 'true' ? request.backupConsent : undefined,
      );
    }
    const { maskedGoal, taskInput, taskRequestHash, replayHash } = this.computeActionBindingFields(actor.userId, conversationId, request);
    return this.prisma.$transaction(async (tx) => {
      await operatorAdmissionLock(tx);
      const lockedPrior = await tx.learningCompanionTurn.findUnique({
        where: { ownerId_requestId: { ownerId: actor.userId, requestId: request.requestId } },
      });
      if (lockedPrior) {
        if (lockedPrior.requestHash !== requestHash) throw operatorError('REQUEST_MISMATCH');
        return this.actionAdmissionDescriptor(actor.userId, conversationId, lockedPrior);
      }
      const conversation = await this.lockConversation(tx, conversationId);
      if (conversation.ownerId !== actor.userId) throw operatorError('NOT_FOUND', 404);
      const now = new Date();
      if (conversation.status !== 'ACTIVE' || conversation.payloadExpiresAt <= now) throw operatorError('EXPIRED');
      if (!request.unifiedTurnId && (conversation.termsVersion !== this.config.termsVersion || conversation.profileVersion !== this.config.profileVersion)) {
        throw operatorError('CONSENT_STALE');
      }
      if (request.unifiedTurnId) {
        if (conversation.engineVersion !== 'UNIFIED_V1' || conversation.consentScope !== 'CHAT_ONLY'
          || conversation.profileVersion !== unifiedProfile!.profileVersion || conversation.termsVersion !== unifiedProfile!.termsVersion) {
          throw operatorError('CONSENT_STALE');
        }
        const sourceTurn = await tx.learningCompanionTurn.findFirst({ where: { id: request.unifiedTurnId, ownerId: actor.userId,
          conversationId, status: 'COMPLETED', payloadExpiresAt: { gt: now } } });
        const sourceRun = await tx.aiUnifiedRun.findUnique({ where: { turnId: request.unifiedTurnId } });
        if (!sourceTurn || sourceTurn.id !== request.unifiedTurnId || sourceTurn.ownerId !== actor.userId
          || sourceTurn.conversationId !== conversationId || sourceTurn.status !== 'COMPLETED' || sourceTurn.payloadExpiresAt <= now
          || !sourceRun || sourceRun.turnId !== sourceTurn.id || sourceRun.ownerId !== actor.userId
          || sourceRun.conversationId !== conversationId || sourceRun.status !== 'COMPLETED' || sourceRun.purpose !== 'MAIN'
          || sourceRun.payloadExpiresAt <= now || sourceRun.tombstonedAt) throw operatorError('STALE_TASK');
        if (sourceRun.profileVersion !== unifiedProfile!.profileVersion || sourceRun.termsVersion !== unifiedProfile!.termsVersion) {
          throw operatorError('CONSENT_STALE');
        }
        const unifiedInput = record(sourceTurn.input) && record(sourceTurn.input.unified) ? sourceTurn.input.unified : undefined;
        const result = record(sourceTurn.result) ? sourceTurn.result : undefined;
        const answer = result ? companionDraftAnswerSchema.safeParse(result.answer) : undefined;
        const action = answer?.success ? answer.data.actionDecision : undefined;
        const matchesAction = request.append
          ? action?.kind === 'PREPARE_APPEND' && action.roadmapId === request.append.planId
            && action.expectedRevision === request.append.expectedRevision && action.skillRoadmapId === request.append.skillRoadmapId
          : action?.kind === 'PREPARE_CREATE' && action.goal === request.goal;
        if (!unifiedInput || unifiedInput.runId !== sourceRun.id || unifiedInput.purpose !== 'MAIN' || !answer?.success
          || !matchesAction) {
          throw operatorError('STALE_TASK');
        }
      } else if (conversation.consentScope !== COMPANION_SHARED_CONSENT_SCOPE
        || conversation.operatorConsentProfileVersion !== request.operatorConsent.profileVersion
        || conversation.operatorConsentTermsVersion !== request.operatorConsent.termsVersion) throw operatorError('CONSENT_STALE');
      if (conversation.revision !== request.expectedRevision) throw operatorError('STALE_TASK');
      const liveTurn = await tx.learningCompanionTurn.findFirst({
        where: { ownerId: actor.userId, status: { in: [...TURN_PAYLOAD_STATUSES] } },
        select: { id: true },
      });
      if (liveTurn) throw operatorError('BUSY', 429);
      const devSession = developmentSession();
      const parkedBeforeMs = browserLiveSession()?.startsAt ?? devSession?.startsAt;
      const actorCapacityScope = parkedBeforeMs !== undefined ? Prisma.sql`AND NOT ("acceptedAt" < ${new Date(parkedBeforeMs)}
        AND status IN ('WAITING_INPUT', 'WAITING_CONFIRMATION') AND "workerSlot" IS NULL AND "leaseUntil" IS NULL)` : Prisma.empty;
      const admitted = await this.operatorTasks!.assertAdmissionInTransaction?.(tx, actor, taskInput, actorCapacityScope, now);
      const writerGeneration = admitted?.writerGeneration ?? await this.activeGeneration(tx);
      const turn = await tx.learningCompanionTurn.create({
        data: {
          id: randomUUID(),
          conversationId,
          ownerId: actor.userId,
          requestId: request.requestId,
          requestHash,
          sequence: conversation.nextSequence,
          conversationRevision: conversation.revision + 1,
          backgroundRevision: 1,
          status: 'COMPLETED',
          revision: 1,
          writerGeneration,
          dispatchState: 'NOT_SENT',
          payloadExpiresAt: conversation.payloadExpiresAt,
          metadataExpiresAt: conversation.metadataExpiresAt,
          input: operatorJson({
            kind: 'ACTION_HANDOFF',
            goal: maskedGoal,
            actionBinding: {
              phase: 'PREPARED',
              goal: maskedGoal,
              requestHash,
              ...(request.unifiedTurnId ? { unifiedTurnId: request.unifiedTurnId } : {}),
              operatorRequestId: request.requestId,
              taskRequestHash,
              expectedRevision: request.expectedRevision,
              operatorConsent: request.operatorConsent,
              replayHash,
              ...(request.selectedSkillRoadmapIds?.length ? { selectedSkillRoadmapIds: request.selectedSkillRoadmapIds } : {}),
              ...(request.compositionDraft ? { compositionDraft: request.compositionDraft } : {}),
              ...(request.backupConsent ? { backupConsent: request.backupConsent } : {}),
              ...(request.append ? { append: request.append } : {}),
            },
          }),
        },
      });
      await tx.learningCompanionConversation.update({
        where: { id: conversation.id },
        data: { revision: { increment: 1 }, nextSequence: { increment: 1 } },
      });
      return this.actionAdmissionDescriptor(actor.userId, conversationId, turn);
    }, { timeout: 15_000 });
  }

  private actionAdmissionDescriptor(actorId: string, conversationId: string, turn: LearningCompanionTurn): PreparedCompanionActionAdmission {
    if (!record(turn.input) || turn.input.kind !== 'ACTION_HANDOFF' || !record(turn.input.actionBinding)) throw operatorError('RECOVERY_UNAVAILABLE');
    const binding = turn.input.actionBinding;
    const consent = record(binding.operatorConsent) && binding.operatorConsent.accepted === true
      && typeof binding.operatorConsent.termsVersion === 'string' && typeof binding.operatorConsent.profileVersion === 'string'
      ? { termsVersion: binding.operatorConsent.termsVersion, profileVersion: binding.operatorConsent.profileVersion, accepted: true as const } : undefined;
    if (typeof binding.operatorRequestId !== 'string' || !UUID_PATTERN.test(binding.operatorRequestId)
      || typeof binding.taskRequestHash !== 'string' || !/^[a-f0-9]{64}$/u.test(binding.taskRequestHash) || !consent) {
      throw operatorError('RECOVERY_UNAVAILABLE');
    }
    const selectedSkillRoadmapIds = Array.isArray(binding.selectedSkillRoadmapIds)
      && binding.selectedSkillRoadmapIds.every((id): id is string => typeof id === 'string')
      && binding.selectedSkillRoadmapIds.length > 0
      ? binding.selectedSkillRoadmapIds : undefined;
    const append = companionAppendBindingSchema.safeParse(binding.append);
    if (binding.append !== undefined && !append.success) throw operatorError('RECOVERY_UNAVAILABLE');
    const compositionDraftParsed = binding.compositionDraft === undefined ? undefined : ownerComposedRoadmapInputV3Schema.safeParse(binding.compositionDraft);
    if (compositionDraftParsed && !compositionDraftParsed.success) throw operatorError('RECOVERY_UNAVAILABLE');
    return {
      actorId,
      conversationId,
      turnId: turn.id,
      requestId: binding.operatorRequestId,
      taskId: deriveAgentTaskId(actorId, binding.operatorRequestId),
      taskRequestHash: binding.taskRequestHash,
      consent,
      ...(selectedSkillRoadmapIds ? { selectedSkillRoadmapIds } : {}),
      ...(compositionDraftParsed?.success ? { compositionDraft: compositionDraftParsed.data } : {}),
      ...(append.success ? { append: append.data } : {}),
      ...(binding.kind === 'EDIT_OWNED_ROADMAP' && Array.isArray(binding.operations) && record(binding.recipe)
        ? { kind: 'EDIT_OWNED_ROADMAP' as const, operations: binding.operations.filter((op): op is string => typeof op === 'string'), recipe: binding.recipe }
        : {}),
    };
  }

  private async prepareItemEditRoadmapAction(
    actor: TaskActor,
    conversationId: string,
    rawInput: PrepareCompanionItemEditActionRequest,
  ): Promise<PreparedCompanionActionAdmission> {
    const parsed = prepareCompanionItemEditActionRequestSchema.safeParse(rawInput);
    if (!parsed.success) throw operatorError('INVALID_INPUT', 400);
    const request = parsed.data;
    const requestHash = personalFingerprint({ actorId: actor.userId, conversationId, request });
    const existing = await this.prisma.learningCompanionTurn.findUnique({
      where: { ownerId_requestId: { ownerId: actor.userId, requestId: request.requestId } },
    });
    if (existing) {
      if (existing.requestHash !== requestHash) throw operatorError('REQUEST_MISMATCH');
      if (!record(existing.input) || existing.input.kind !== 'ACTION_HANDOFF' || !record(existing.input.actionBinding)) {
        throw operatorError('RECOVERY_UNAVAILABLE');
      }
      return this.actionAdmissionDescriptor(actor.userId, conversationId, existing);
    }
    await this.assertAdmission(actor);
    await this.assertActive(actor);
    if (!this.operatorTasks) throw operatorError('UNAVAILABLE', 503);
    await this.operatorTasks.refreshRuntimePolicy(actor);
    const operatorPolicy = this.operatorTasks.policy;
    if (!operatorPolicy.enabled || !isAgentPolicyEnabled(operatorPolicy)) throw operatorError('UNAVAILABLE', 503);
    const expectedTermsVersion = operatorPolicy.providerEnabled ? operatorPolicy.provider?.termsVersion : operatorPolicy.version;
    if (request.operatorConsent.profileVersion !== operatorPolicy.profileVersion
      || request.operatorConsent.termsVersion !== expectedTermsVersion) {
      throw operatorError('CONSENT_STALE');
    }
    const unifiedProfile = await this.unified?.consentProfile(actor);
    if (!unifiedProfile) throw operatorError('UNAVAILABLE', 503);

    const taskInput = {
      requestId: request.requestId,
      kind: 'EDIT_OWNED_ROADMAP' as const,
      operations: [request.operation],
      recipe: request.recipe,
      consent: request.operatorConsent,
    };
    const taskRequestHash = operatorRequestHash(taskInput);
    const replayHash = personalFingerprint({
      actorId: actor.userId,
      conversationId,
      request: {
        action: 'PREPARE_ITEM_EDIT',
        requestId: request.requestId,
        expectedRevision: request.expectedRevision,
        unifiedTurnId: request.unifiedTurnId,
        operation: request.operation,
        recipe: request.recipe,
        operatorConsent: request.operatorConsent,
      },
    });
    return this.prisma.$transaction(async (tx) => {
      await operatorAdmissionLock(tx);
      const lockedPrior = await tx.learningCompanionTurn.findUnique({
        where: { ownerId_requestId: { ownerId: actor.userId, requestId: request.requestId } },
      });
      if (lockedPrior) {
        if (lockedPrior.requestHash !== requestHash) throw operatorError('REQUEST_MISMATCH');
        return this.actionAdmissionDescriptor(actor.userId, conversationId, lockedPrior);
      }
      const conversation = await this.lockConversation(tx, conversationId);
      if (conversation.ownerId !== actor.userId) throw operatorError('NOT_FOUND', 404);
      const now = new Date();
      if (conversation.status !== 'ACTIVE' || conversation.payloadExpiresAt <= now) throw operatorError('EXPIRED');
      if (conversation.engineVersion !== 'UNIFIED_V1' || conversation.consentScope !== 'CHAT_ONLY'
        || conversation.profileVersion !== unifiedProfile.profileVersion || conversation.termsVersion !== unifiedProfile.termsVersion) {
        throw operatorError('CONSENT_STALE');
      }
      const sourceTurn = await tx.learningCompanionTurn.findFirst({
        where: { id: request.unifiedTurnId, ownerId: actor.userId, conversationId, status: 'COMPLETED', payloadExpiresAt: { gt: now } },
      });
      const sourceRun = await tx.aiUnifiedRun.findUnique({ where: { turnId: request.unifiedTurnId } });
      if (!sourceTurn || sourceTurn.status !== 'COMPLETED' || sourceTurn.payloadExpiresAt <= now
        || !sourceRun || sourceRun.turnId !== sourceTurn.id || sourceRun.ownerId !== actor.userId
        || sourceRun.conversationId !== conversationId || sourceRun.status !== 'COMPLETED' || sourceRun.purpose !== 'MAIN'
        || sourceRun.payloadExpiresAt <= now || sourceRun.tombstonedAt) throw operatorError('STALE_TASK');
      if (sourceRun.profileVersion !== unifiedProfile.profileVersion || sourceRun.termsVersion !== unifiedProfile.termsVersion) {
        throw operatorError('CONSENT_STALE');
      }
      const unifiedInput = record(sourceTurn.input) && record(sourceTurn.input.unified) ? sourceTurn.input.unified : undefined;
      const result = record(sourceTurn.result) ? sourceTurn.result : undefined;
      const answer = result ? companionDraftAnswerSchema.safeParse(result.answer) : undefined;
      const decision = answer?.success ? answer.data.actionDecision : undefined;
      if (!unifiedInput || unifiedInput.runId !== sourceRun.id || unifiedInput.purpose !== 'MAIN' || !decision
        || decision.kind !== 'PREPARE_ITEM_EDIT' || decision.target.planId !== request.recipe.planId) {
        throw operatorError('STALE_TASK');
      }
      if (conversation.revision !== request.expectedRevision) throw operatorError('STALE_TASK');
      const liveTurn = await tx.learningCompanionTurn.findFirst({
        where: { ownerId: actor.userId, status: { in: [...TURN_PAYLOAD_STATUSES] } },
        select: { id: true },
      });
      if (liveTurn) throw operatorError('BUSY', 429);
      const admitted = await this.operatorTasks!.assertAdmissionInTransaction?.(tx, actor, taskInput as any, Prisma.empty, now);
      const writerGeneration = admitted?.writerGeneration ?? await this.activeGeneration(tx);
      const maskedGoal = maskOperatorGoal(decision.summary);
      const turn = await tx.learningCompanionTurn.create({
        data: {
          id: randomUUID(),
          conversationId,
          ownerId: actor.userId,
          requestId: request.requestId,
          requestHash,
          sequence: conversation.nextSequence,
          conversationRevision: conversation.revision + 1,
          backgroundRevision: 1,
          status: 'COMPLETED',
          revision: 1,
          writerGeneration,
          dispatchState: 'NOT_SENT',
          payloadExpiresAt: conversation.payloadExpiresAt,
          metadataExpiresAt: conversation.metadataExpiresAt,
          input: operatorJson({
            kind: 'ACTION_HANDOFF',
            goal: maskedGoal,
            actionBinding: {
              phase: 'PREPARED',
              kind: 'EDIT_OWNED_ROADMAP',
              goal: maskedGoal,
              operations: [request.operation],
              recipe: request.recipe,
              requestHash,
              unifiedTurnId: request.unifiedTurnId,
              operatorRequestId: request.requestId,
              taskRequestHash,
              expectedRevision: request.expectedRevision,
              operatorConsent: request.operatorConsent,
              replayHash,
            },
          }),
        },
      });
      await tx.learningCompanionConversation.update({
        where: { id: conversation.id },
        data: { revision: { increment: 1 }, nextSequence: { increment: 1 } },
      });
      return this.actionAdmissionDescriptor(actor.userId, conversationId, turn);
    }, { timeout: 15_000 });
  }

  async bindAdmittedRoadmapAction(actor: TaskActor, conversationId: string, requestId: string, rawAdmission: OwnerAdmission): Promise<CompanionRoadmapActionAccepted> {
    validRole(actor);
    const admission = ownerAdmissionSchema.parse(rawAdmission);
    if (!this.operatorTasks || !UUID_PATTERN.test(conversationId) || !UUID_PATTERN.test(requestId)) throw operatorError('UNAVAILABLE', 503);
    const turn = await this.prisma.learningCompanionTurn.findFirst({ where: { ownerId: actor.userId, conversationId, requestId } });
    if (!turn || turn.status !== 'COMPLETED' || turn.payloadExpiresAt <= new Date()) throw operatorError('RECOVERY_UNAVAILABLE');
    const descriptor = this.actionAdmissionDescriptor(actor.userId, conversationId, turn);
    if (descriptor.requestId !== requestId || admission.taskId !== descriptor.taskId || admission.requestId !== requestId) throw operatorError('REQUEST_MISMATCH');
    const input = turn.input as Record<string, unknown>;
    const actionBinding = input.actionBinding as Record<string, unknown>;
    const goal = typeof actionBinding.goal === 'string' ? actionBinding.goal : '';
    if (!goal) throw operatorError('RECOVERY_UNAVAILABLE');
    const appendParsed = companionAppendBindingSchema.safeParse(actionBinding.append);
    if (actionBinding.append !== undefined && !appendParsed.success) throw operatorError('RECOVERY_UNAVAILABLE');
    const append = appendParsed.success ? appendParsed.data : undefined;
    const backupConsent = record(actionBinding.backupConsent) && actionBinding.backupConsent.accepted === true
      && typeof actionBinding.backupConsent.termsVersion === 'string' && typeof actionBinding.backupConsent.profileVersion === 'string'
      ? {
          termsVersion: actionBinding.backupConsent.termsVersion,
          profileVersion: actionBinding.backupConsent.profileVersion,
          accepted: true as const,
        }
      : undefined;
    const compositionChildRaw = actionBinding.compositionChild;
    const compositionChildParsed = compositionChildBudgetSchema.safeParse(compositionChildRaw);
    if (compositionChildRaw !== undefined && !compositionChildParsed.success) throw operatorError('RECOVERY_UNAVAILABLE');
    const compositionChild: CompositionChildBudgetV1 | undefined = compositionChildParsed.success ? compositionChildParsed.data : undefined;
    const startPayload = actionBinding.kind === 'EDIT_OWNED_ROADMAP' && descriptor.operations?.length && descriptor.recipe
      ? {
          requestId,
          kind: 'EDIT_OWNED_ROADMAP' as const,
          operations: descriptor.operations as any,
          recipe: descriptor.recipe as any,
          consent: descriptor.consent,
        }
      : {
          requestId,
          kind: 'GOAL_TO_SKILLS' as const,
          goal,
          consent: descriptor.consent,
          ...(descriptor.selectedSkillRoadmapIds ? { selectedSkillRoadmapIds: descriptor.selectedSkillRoadmapIds } : {}),
          ...(descriptor.compositionDraft ? { compositionDraft: descriptor.compositionDraft } : {}),
          ...(backupConsent ? { backupConsent } : {}),
          ...(append ? { append } : {}),
        };
    const task = await this.operatorTasks.start(actor, startPayload,
      { conversationId, turnId: turn.id, requestHash: String(actionBinding.requestHash), ...(compositionChild ? { compositionChild } : {}) },
      admission, descriptor.taskRequestHash);
    if (actionBinding.phase === 'PREPARED') {
      await this.bindPreparedRoadmapAction(actor, conversationId, turn.id, requestId, String(actionBinding.requestHash), goal,
        task.id, Number.isSafeInteger(actionBinding.expectedRevision) ? Number(actionBinding.expectedRevision) : undefined,
        descriptor.consent, typeof actionBinding.replayHash === 'string' ? actionBinding.replayHash : undefined);
    } else if (actionBinding.phase !== 'BOUND' || actionBinding.taskId !== task.id) throw operatorError('REQUEST_MISMATCH');
    if (typeof actionBinding.compositionOriginTurnId === 'string') {
      await this.attachCompositionOperatorChild(actor.userId, conversationId, actionBinding.compositionOriginTurnId,
        task.id, actionBinding.compositionSelection);
    }
    return companionRoadmapActionAcceptedSchema.parse({ conversationId, turnId: turn.id, taskId: task.id, revision: turn.conversationRevision });
  }

  private async attachCompositionOperatorChild(actorId: string, conversationId: string, originTurnId: string,
    childTaskId: string, rawSelection: unknown): Promise<void> {
    if (!record(rawSelection)) throw operatorError('RECOVERY_UNAVAILABLE');
    await this.prisma.$transaction(async (tx) => {
      await operatorAdmissionLock(tx);
      const conversation = await this.lockConversation(tx, conversationId);
      const origin = await lockCompanionTurn(tx, originTurnId);
      const composition = storedComposition(origin.result);
      if (conversation.ownerId !== actorId || conversation.status !== 'ACTIVE' || origin.ownerId !== actorId
        || origin.conversationId !== conversationId || origin.status !== 'COMPLETED' || !composition
        || serviceBodyHash(composition.selection ?? null) !== serviceBodyHash(rawSelection)) throw operatorError('STALE_TASK');
      const journal = record(origin.usageJournal) ? origin.usageJournal : {};
      const prior = readCompanionRecoveryLocator(journal);
      if (prior && (prior.originTurnId !== originTurnId || prior.childTaskId !== childTaskId)) throw operatorError('REQUEST_MISMATCH');
      await tx.learningCompanionTurn.update({ where: { id: origin.id }, data: {
        usageJournal: operatorJson(attachCompanionRecoveryLocator(journal, { version: 1, originTurnId, childTaskId })),
      } });
    }, { timeout: 15_000 });
  }
  async recoverRoadmapAction(actor: TaskActor, conversationId: string, input: RecoverCompanionRoadmapActionRequest): Promise<PreparedCompanionActionAdmission | CompanionRoadmapActionAccepted> {
    validRole(actor);
    if (!UUID_PATTERN.test(conversationId)) throw operatorError('INVALID_INPUT', 400);
    const parsed = recoverCompanionRoadmapActionRequestSchema.safeParse(input);
    if (!parsed.success) throw operatorError('INVALID_INPUT', 400);
    const request = parsed.data;
    if (!this.operatorTasks) throw operatorError('UNAVAILABLE', 503);
    const policy = this.operatorTasks.policy;
    if (!policy.enabled || !isAgentPolicyEnabled(policy)) throw operatorError('UNAVAILABLE', 503);
    const expectedTermsVersion = policy.providerEnabled ? policy.provider?.termsVersion : policy.version;
    if (request.operatorConsent && (request.operatorConsent.termsVersion !== expectedTermsVersion
      || request.operatorConsent.profileVersion !== policy.profileVersion)) throw operatorError('CONSENT_STALE');

    const turn = await this.prisma.learningCompanionTurn.findFirst({ where: {
      ownerId: actor.userId, conversationId, requestId: request.requestId,
    }, include: { conversation: true } });
    if (!turn || turn.status !== 'COMPLETED' || turn.payloadExpiresAt <= new Date() || !record(turn.input)
      || turn.input.kind !== 'ACTION_HANDOFF' || !record(turn.input.actionBinding)) throw operatorError('RECOVERY_UNAVAILABLE');
    const binding = turn.input.actionBinding;
    if (binding.operatorRequestId !== request.requestId || typeof binding.goal !== 'string'
      || typeof binding.requestHash !== 'string' || turn.requestHash !== binding.requestHash) throw operatorError('RECOVERY_UNAVAILABLE');

    const expectedRevision = Number.isSafeInteger(binding.expectedRevision) && Number(binding.expectedRevision) > 0
      ? Number(binding.expectedRevision) : undefined;
    const consentValue = binding.operatorConsent;
    const operatorConsent = record(consentValue) && consentValue.accepted === true
      && typeof consentValue.termsVersion === 'string' && typeof consentValue.profileVersion === 'string'
      ? { termsVersion: consentValue.termsVersion, profileVersion: consentValue.profileVersion, accepted: true as const } : undefined;
    const selectedSkillRoadmapIds = Array.isArray(binding.selectedSkillRoadmapIds)
      && binding.selectedSkillRoadmapIds.every((id): id is string => typeof id === 'string')
      && binding.selectedSkillRoadmapIds.length > 0
      ? binding.selectedSkillRoadmapIds : undefined;
    const parsedAppend = companionAppendBindingSchema.safeParse(binding.append);
    if (binding.append !== undefined && !parsedAppend.success) throw operatorError('RECOVERY_UNAVAILABLE');
    const append = parsedAppend.success ? parsedAppend.data : undefined;
    const backupConsent = record(binding.backupConsent) && binding.backupConsent.accepted === true
      && typeof binding.backupConsent.termsVersion === 'string' && typeof binding.backupConsent.profileVersion === 'string'
      ? { termsVersion: binding.backupConsent.termsVersion, profileVersion: binding.backupConsent.profileVersion, accepted: true as const } : undefined;
    const exactRecovery = expectedRevision !== undefined && operatorConsent !== undefined;
    const lookupOnlyRequest = request.expectedRevision === undefined && request.operatorConsent === undefined;
    if (expectedRevision !== undefined && operatorConsent) {
      if (!lookupOnlyRequest && (request.expectedRevision !== expectedRevision || !request.operatorConsent
        || request.operatorConsent.termsVersion !== operatorConsent.termsVersion
        || request.operatorConsent.profileVersion !== operatorConsent.profileVersion)) {
        throw operatorError('REQUEST_MISMATCH');
      }
      const isEditOwnedBinding = binding.kind === 'EDIT_OWNED_ROADMAP';
      const replayRequest = isEditOwnedBinding
        ? {
            action: 'PREPARE_ITEM_EDIT',
            requestId: request.requestId,
            expectedRevision,
            unifiedTurnId: binding.unifiedTurnId,
            operation: Array.isArray(binding.operations) ? binding.operations[0] : undefined,
            recipe: binding.recipe,
            operatorConsent,
          }
        : {
            requestId: request.requestId,
            expectedRevision,
            goal: binding.goal,
            operatorConsent,
            ...(selectedSkillRoadmapIds ? { selectedSkillRoadmapIds } : {}),
            ...(binding.compositionDraft ? { compositionDraft: binding.compositionDraft } : {}),
            ...(append ? { append } : {}),
            ...(backupConsent ? { backupConsent } : {}),
          };
      const composedSelectionRequest = binding.compositionSelectionRequest === undefined
        ? undefined : selectComposedActionV1Schema.safeParse(binding.compositionSelectionRequest);
      if (composedSelectionRequest && !composedSelectionRequest.success) throw operatorError('RECOVERY_UNAVAILABLE');
      const replayHash = composedSelectionRequest?.success
        ? personalFingerprint({ actorId: actor.userId, conversationId, request: composedSelectionRequest.data })
        : personalFingerprint({ actorId: actor.userId, conversationId, request: replayRequest });
      if (replayHash !== binding.replayHash) throw operatorError('RECOVERY_UNAVAILABLE');
      if (binding.phase === 'PREPARED') {
        await this.assertAdmission(actor);
        if (turn.conversation.ownerId !== actor.userId || turn.conversation.status !== 'ACTIVE'
          || turn.conversation.payloadExpiresAt <= new Date()) throw operatorError('RECOVERY_UNAVAILABLE');
        if (typeof binding.unifiedTurnId === 'string') {
          const unifiedProfile = await this.unified?.consentProfile(actor);
          if (!unifiedProfile || turn.conversation.engineVersion !== 'UNIFIED_V1' || turn.conversation.consentScope !== 'CHAT_ONLY'
            || turn.conversation.termsVersion !== unifiedProfile.termsVersion
            || turn.conversation.profileVersion !== unifiedProfile.profileVersion) throw operatorError('CONSENT_STALE');
          const sourceTurn = await this.prisma.learningCompanionTurn.findFirst({ where: { id: binding.unifiedTurnId,
            ownerId: actor.userId, conversationId, status: 'COMPLETED', payloadExpiresAt: { gt: new Date() } } });
          const sourceRun = await this.prisma.aiUnifiedRun.findUnique({ where: { turnId: binding.unifiedTurnId } });
          const unifiedInput = record(sourceTurn?.input) && record(sourceTurn.input.unified) ? sourceTurn.input.unified : undefined;
          const sourceResult = record(sourceTurn?.result) ? sourceTurn.result : undefined;
          const answer = sourceResult ? companionDraftAnswerSchema.safeParse(sourceResult.answer) : undefined;
          const action = answer?.success ? answer.data.actionDecision : undefined;
          const editPlanMatches = isEditOwnedBinding && action?.kind === 'PREPARE_ITEM_EDIT'
            && record(binding.recipe) && action.target.planId === binding.recipe.planId;
          const createGoalMatches = !isEditOwnedBinding && action?.kind === 'PREPARE_CREATE' && maskOperatorGoal(action.goal) === binding.goal;
          const appendMatches = !isEditOwnedBinding && action?.kind === 'PREPARE_APPEND' && record(binding.append)
            && action.roadmapId === binding.append.planId && action.expectedRevision === binding.append.expectedRevision
            && action.skillRoadmapId === binding.append.skillRoadmapId;
          if (!sourceTurn || sourceTurn.ownerId !== actor.userId || sourceTurn.conversationId !== conversationId
            || sourceTurn.status !== 'COMPLETED' || sourceTurn.payloadExpiresAt <= new Date() || !unifiedInput
            || unifiedInput.runId !== sourceRun?.id || unifiedInput.purpose !== 'MAIN'
            || !sourceRun || sourceRun.ownerId !== actor.userId || sourceRun.conversationId !== conversationId
            || sourceRun.turnId !== sourceTurn.id || sourceRun.status !== 'COMPLETED' || sourceRun.purpose !== 'MAIN'
            || sourceRun.payloadExpiresAt <= new Date() || sourceRun.tombstonedAt
            || sourceRun.profileVersion !== unifiedProfile.profileVersion || sourceRun.termsVersion !== unifiedProfile.termsVersion
            || (!editPlanMatches && !createGoalMatches && !appendMatches)) throw operatorError('STALE_TASK');
        } else if (turn.conversation.termsVersion !== this.config.termsVersion
          || turn.conversation.profileVersion !== this.config.profileVersion) throw operatorError('CONSENT_STALE');
        return this.actionAdmissionDescriptor(actor.userId, conversationId, turn);
      }
      if (binding.phase !== 'BOUND' || typeof binding.taskId !== 'string') throw operatorError('RECOVERY_UNAVAILABLE');
    } else if (binding.phase !== 'PREPARED' && binding.phase !== 'BOUND') {
      throw operatorError('RECOVERY_UNAVAILABLE');
    }

    if (!exactRecovery && (expectedRevision !== undefined || operatorConsent || request.expectedRevision || request.operatorConsent)) {
      throw operatorError('RECOVERY_UNAVAILABLE');
    }
    let task;
    try { task = await this.operatorTasks.getByRequestId(actor, request.requestId); }
    catch { throw operatorError('RECOVERY_UNAVAILABLE'); }
    const payload = record(task.payload) ? task.payload : undefined;
    const isEditOwnedTask = binding.kind === 'EDIT_OWNED_ROADMAP';
    const taskRequestHash = typeof binding.taskRequestHash === 'string' ? binding.taskRequestHash : binding.goal === maskOperatorGoal(binding.goal)
      ? operatorRequestHash({
          requestId: request.requestId,
          kind: 'GOAL_TO_SKILLS',
          goal: binding.goal,
          consent: { termsVersion: expectedTermsVersion, profileVersion: policy.profileVersion, accepted: true },
          ...(selectedSkillRoadmapIds ? { selectedSkillRoadmapIds } : {}),
          ...(backupConsent ? { backupConsent } : {}),
        }) : undefined;
    const recoveredKindMatches = isEditOwnedTask
      ? (task.kind === 'EDIT_OWNED_ROADMAP'
        && serviceBodyHash({ operations: payload?.operations ?? null, recipe: payload?.recipe ?? null })
        === serviceBodyHash({ operations: binding.operations ?? null, recipe: binding.recipe ?? null }))
      : (task.kind === 'GOAL_TO_SKILLS' && payload?.goal === binding.goal);
    if (task.ownerId !== actor.userId || task.requestId !== request.requestId || !recoveredKindMatches
      || task.profileVersion !== policy.profileVersion
      || task.consentVersion !== expectedTermsVersion || task.policyVersion !== policy.version
      || task.manifestVersion !== policy.manifestVersion || task.requestHash !== taskRequestHash
      || binding.phase === 'BOUND' && binding.taskId !== task.id) throw operatorError('RECOVERY_UNAVAILABLE');
    if (binding.phase === 'PREPARED') {
      await this.bindPreparedRoadmapAction(actor, conversationId, turn.id, request.requestId, binding.requestHash, binding.goal, task.id);
    }
    return companionRoadmapActionAcceptedSchema.parse({ conversationId, turnId: turn.id, taskId: task.id, revision: turn.conversationRevision });
  }

  async getTurnByRequest(actor: TaskActor, conversationId: string, requestId: string): Promise<CompanionTurnAccepted> {
    validRole(actor);
    const row = await this.prisma.learningCompanionTurn.findFirst({
      where: { ownerId: actor.userId, conversationId, requestId, conversation: { status: 'ACTIVE' } },
      select: { id: true, conversationRevision: true },
    });
    if (!row) throw operatorError('NOT_FOUND', 404);
    return companionTurnAcceptedSchema.parse({ conversationId, turnId: row.id, revision: row.conversationRevision });
  }

  async getTurn(actor: TaskActor, conversationId: string, turnId: string): Promise<CompanionTurnView> {
    validRole(actor);
    const row = await this.prisma.learningCompanionTurn.findFirst({ where: { id: turnId, conversationId, ownerId: actor.userId },
      include: { conversation: true } });
    if (!row) throw operatorError('NOT_FOUND', 404);
    if (row.status === 'UNKNOWN' && this.unified
      && await this.unified.ledger.reconcileKnownStudyFailure(actor.userId, conversationId, turnId)) {
      const reconciled = await this.prisma.learningCompanionTurn.findUnique({ where: { id: turnId } });
      if (reconciled) return this.readTurnView(reconciled, row.conversation.status);
    }
    const current = await this.reconcileVisibleComposition(actor, row);
    return this.readTurnView(current, row.conversation.status);
  }

  async revealCompanionPractice(actor: TaskActor, conversationId: string, turnId: string, input: RevealCompanionPracticeRequest) {
    validRole(actor);
    const request = revealCompanionPracticeRequestSchema.parse(input);
    const hash = personalFingerprint({conversationId, turnId, request});
    const result = await this.prisma.$transaction(async tx => {
      await operatorAdmissionLock(tx);
      const conversation = await this.lockConversation(tx, conversationId);
      if (conversation.ownerId !== actor.userId) throw operatorError('NOT_FOUND', 404);
      if (conversation.status !== 'ACTIVE' || conversation.payloadExpiresAt <= new Date()) throw operatorError('EXPIRED');
      const turn = await lockCompanionTurn(tx, turnId);
      if (turn.ownerId !== actor.userId || turn.conversationId !== conversationId) throw operatorError('NOT_FOUND', 404);
      if (turn.payloadExpiresAt <= new Date()) throw operatorError('EXPIRED');
      if (turn.status !== 'COMPLETED' || !record(turn.input) || turn.input.mode !== 'PRACTICE' || !record(turn.result)
        || turn.input.contextRefs || turn.input.lineage) throw operatorError('NOT_FOUND', 404);
      const receipts = z.array(z.object({requestId: z.string().uuid(), hash: z.string().regex(/^[a-f0-9]{64}$/)}).strict()).max(10).parse(turn.result.receipts ?? []);
      const receipt = receipts.find(value => value.requestId === request.requestId);
      if (receipt) {
        if (receipt.hash !== hash) throw operatorError('REQUEST_MISMATCH');
        return {row: turn, revision: conversation.revision};
      }
      throw operatorError('UNAVAILABLE', 503);
    });
    return {conversationId, revision: result.revision, turn: await this.readTurnView(result.row, 'ACTIVE')};
  }

  private async terminalizePendingIntent(actorId: string, conversationId: string, turnId: string, traceId: string) {
    const candidate = await this.prisma.learningCompanionTurn.findFirst({ where: { id: turnId, ownerId: actorId, conversationId } });
    const candidateResult = candidate && record(candidate.result) ? candidate.result : undefined;
    if (isCloneActionResult(candidateResult)) {
      await this.revokeCloneProposal(actorId, turnId, turnId, traceId);
    }
    await this.prisma.$transaction(async tx => {
      const turn = await lockCompanionTurn(tx, turnId);
      if (turn.ownerId !== actorId || turn.conversationId !== conversationId || turn.status !== 'COMPLETED' || !record(turn.result)) return;
      const intent = companionPendingIntentSchema.safeParse(turn.result.pendingIntent);
      if (!intent.success || intent.data.status === 'TERMINAL_CANCELLED') return;
      await tx.learningCompanionTurn.update({ where: { id: turn.id }, data: {
        result: operatorJson({ ...turn.result, pendingIntent: { ...intent.data, status: 'TERMINAL_CANCELLED', stateRevision: intent.data.stateRevision + 1 } }),
        revision: { increment: 1 },
      } });
      await tx.learningCompanionConversation.update({ where: { id: conversationId }, data: { revision: { increment: 1 } } });
    }, { timeout: 15_000 });
  }

  private async revokeCloneProposal(actorId: string, turnId: string, requestId: string, traceId: string, allowConfirmed = false): Promise<CloneRevocationResult> {
    if (!this.contexts) throw operatorError('OWNER_UNAVAILABLE', 503);
    let proposal: Awaited<ReturnType<RemoteCompanionContextResolver['owner']['findCloneProposalForTurn']>>;
    try { proposal = await this.contexts.owner.findCloneProposalForTurn(actorId, turnId, { traceId }); }
    catch { throw operatorError('OWNER_UNAVAILABLE', 503); }
    if (!proposal) return { status: 'ABSENT' as const };
    if (proposal.status === 'CANCELLED' || proposal.status === 'EXPIRED') return { status: proposal.status };
    if (proposal.status === 'CONFIRMED') {
      if (!allowConfirmed) throw operatorError('STALE_TASK', 409);
      return { status: 'CONFIRMED' as const, proposalId: proposal.proposalId,
        unresolved: proposal.receipt.status === 'UNKNOWN' || !proposal.readback || proposal.readback.kind === 'UNKNOWN' };
    }
    let revoke: Awaited<ReturnType<RemoteCompanionContextResolver['owner']['cancelCloneProposalForTurn']>>;
    try { revoke = await this.contexts.owner.cancelCloneProposalForTurn(actorId, turnId, requestId, { traceId }); }
    catch { throw operatorError('OWNER_UNAVAILABLE', 503); }
    if (revoke.status !== 'CONFIRMED') return { status: revoke.status as 'ABSENT' | 'CANCELLED' | 'EXPIRED',
      ...(revoke.proposalId ? { proposalId: revoke.proposalId } : {}) };
    if (!allowConfirmed) throw operatorError('STALE_TASK', 409);
    {
      try { proposal = await this.contexts.owner.findCloneProposalForTurn(actorId, turnId, { traceId }); }
      catch { throw operatorError('OWNER_UNAVAILABLE', 503); }
      return { ...revoke, unresolved: !proposal || proposal.status !== 'CONFIRMED' || proposal.receipt.status === 'UNKNOWN'
        || !proposal.readback || proposal.readback.kind === 'UNKNOWN' };
    }
  }

  /** Reconcile native clone progress outside the DB transaction, then commit only against its exact source revision. */
  private async reconcileNativeCloneCompositionAction(actor: TaskActor, conversationId: string, turnId: string): Promise<AgentCompositionV1 | undefined> {
    const snapshot = await this.prisma.learningCompanionTurn.findFirst({ where: { id: turnId, ownerId: actor.userId, conversationId },
      include: { conversation: true } });
    const composition = snapshot ? storedComposition(snapshot.result) : undefined;
    if (!snapshot || !composition || composition.selection?.operation !== 'CLONE'
      || ['COMPLETED', 'CANCELLED', 'EXPIRED'].includes(composition.status)) return composition;
    const locator = readCompanionRecoveryLocator(snapshot.usageJournal);
    if (locator?.originTurnId !== turnId || locator.nativeCloneTurnId !== turnId || !this.contexts) return composition;
    let proposal: unknown;
    try { proposal = await this.contexts.owner.findCloneProposalForTurn(actor.userId, turnId, { traceId: actor.traceId }); }
    catch { return composition; }
    if (!proposal) return composition;
    const next = compositionAfterCloneProposal(composition, proposal);
    if (next === composition) return composition;
    await this.prisma.$transaction(async (tx) => {
      await operatorAdmissionLock(tx);
      const conversation = await this.lockConversation(tx, conversationId);
      const origin = await lockCompanionTurn(tx, turnId);
      const current = storedComposition(origin.result);
      const currentLocator = readCompanionRecoveryLocator(origin.usageJournal);
      if (conversation.ownerId !== actor.userId || conversation.id !== snapshot.conversationId || conversation.status !== 'ACTIVE'
        || conversation.revision !== snapshot.conversation.revision || conversation.payloadExpiresAt <= new Date()
        || origin.ownerId !== actor.userId || origin.conversationId !== conversationId || origin.status !== 'COMPLETED'
        || origin.revision !== snapshot.revision || origin.payloadExpiresAt <= new Date()
        || !current || current.revision !== composition.revision
        || serviceBodyHash(currentLocator ?? null) !== serviceBodyHash(locator)) return;
      await tx.learningCompanionTurn.update({ where: { id: turnId }, data: {
        result: operatorJson({ ...(record(origin.result) ? origin.result : {}), composition: next }), revision: { increment: 1 },
      } });
      await tx.learningCompanionConversation.update({ where: { id: conversationId }, data: { revision: { increment: 1 } } });
    }, { timeout: 15_000 });
    const fresh = await this.prisma.learningCompanionTurn.findFirst({ where: { id: turnId, ownerId: actor.userId, conversationId } });
    return fresh ? storedComposition(fresh.result) : undefined;
  }

  private async compositionRecoveryRetention(turn: LearningCompanionTurn): Promise<CompositionRecoveryRetention | undefined> {
    const journal = record(turn.usageJournal) ? turn.usageJournal : undefined;
    if (!journal || !Object.hasOwn(journal, 'recoveryLocator')) return undefined;
    const locator = readCompanionRecoveryLocator(journal);
    if (!locator || locator.originTurnId !== turn.id) return { locatorHash: serviceBodyHash(journal.recoveryLocator), unresolved: true };
    let unresolved = false;
    let child: { taskId: string; taskRevision: number; status: string; currentOperationId: string | null } | undefined;
    let ownerEvidenceHash: string | undefined;
    if (locator.childTaskId) {
      if (!this.operatorTasks) return { locatorHash: serviceBodyHash(locator), unresolved: true };
      try {
        const task = await this.operatorTasks.get({ userId: turn.ownerId, userRole: 'learner', traceId: `retention-${turn.id}` }, locator.childTaskId);
        const controls = record(task.controls) ? task.controls : {};
        const binding = compositionChildBudgetSchema.safeParse(controls.compositionChild);
        if (task.ownerId !== turn.ownerId || !binding.success || binding.data.parentTurnId !== turn.id) {
          return { locatorHash: serviceBodyHash(locator), unresolved: true };
        }
        child = { taskId: task.id, taskRevision: task.taskRevision, status: task.status, currentOperationId: task.currentOperationId };
        const operation = task.currentOperationId ? await this.prisma.learningOperatorOperation.findFirst({
          where: { id: task.currentOperationId, taskId: task.id, ownerId: turn.ownerId },
        }) : null;
        const outcome = record(task.outcome) ? task.outcome : {};
        const verified = task.status === 'COMPLETED'
          && ['COMPLETE', 'APPLIED_THEN_CHANGED', 'APPLIED_THEN_LEARNING_CHANGED'].includes(String(outcome.kind ?? ''))
          && operatorOperationProofMatches({ ownerId: turn.ownerId, taskId: task.id, operation: operation ?? undefined, outcome });
        unresolved = ['QUEUED', 'RUNNING', 'WAITING_INPUT', 'WAITING_CONFIRMATION', 'APPLY_QUEUED', 'VERIFYING', 'PARTIAL', 'UNKNOWN'].includes(task.status)
          || ['UNKNOWN', 'APPLYING', 'COMMITTED'].includes(operation?.status ?? '') && !verified
          || task.status === 'COMPLETED' && Boolean(task.currentOperationId) && !verified;
      } catch {
        return { locatorHash: serviceBodyHash(locator), unresolved: true };
      }
    }
    if (locator.nativeCloneTurnId) {
      if (!this.contexts) return { locatorHash: serviceBodyHash(locator), unresolved: true, ...(child ? { child } : {}) };
      try {
        const proposal = await this.contexts.owner.findCloneProposalForTurn(turn.ownerId, locator.nativeCloneTurnId,
          { traceId: `retention-${turn.id}` });
        ownerEvidenceHash = serviceBodyHash(proposal);
        if (proposal) {
          const composition = storedComposition(turn.result);
          const bound = proposal.originatingTurnId === locator.originTurnId
            && (!composition?.selection || proposal.sourceRoadmapId === composition.selection.ref.id
              && proposal.sourceFingerprint === composition.selection.sourceFingerprint);
          if (!bound || proposal.status === 'READY'
            || proposal.status === 'CONFIRMED' && (proposal.receipt.status === 'UNKNOWN' || !proposal.readback
              || proposal.readback.kind === 'UNKNOWN')) unresolved = true;
        }
      } catch {
        unresolved = true;
      }
    }
    return { locatorHash: serviceBodyHash(locator), unresolved, ...(child ? { child } : {}), ...(ownerEvidenceHash ? { ownerEvidenceHash } : {}) };
  }

  private async settleCancelledFollowupComposition(tx: PrismaTypes.TransactionClient, actorId: string, conversationId: string,
    followup: LearningCompanionTurn, status: 'CANCELLED' | 'UNKNOWN'): Promise<{ turnId: string; revision: number } | undefined> {
    const input = record(followup.input) ? followup.input : {};
    const ref = companionCompositionRefV1Schema.safeParse(input.compositionRef);
    if (!ref.success || ref.data.turnId === followup.id) return undefined;
    const origin = await lockCompanionTurn(tx, ref.data.turnId);
    const composition = storedComposition(origin.result);
    if (origin.id !== ref.data.turnId || origin.ownerId !== actorId || origin.conversationId !== conversationId
      || origin.status !== 'COMPLETED' || origin.payloadExpiresAt <= new Date() || !composition
      || composition.id !== origin.id || composition.origin.turnId !== origin.id || composition.origin.conversationId !== conversationId
      || composition.revision !== ref.data.revision || composition.status !== 'WAITING_INPUT'
      || composition.selection || composition.selectionReceipt) return undefined;
    const settledSegment = composition.activeStartedAt === undefined ? composition : settleCompositionActiveSegment(composition);
    const settled = settledSegment ?? agentCompositionV1Schema.parse({ ...composition, activeStartedAt: undefined,
      budget: { ...composition.budget, activeUsedMs: 120_000 } });
    const next = agentCompositionV1Schema.parse({ ...settled, revision: composition.revision + 1, status,
      activeStartedAt: undefined,
      steps: settled.steps.map((step) => step.id === 'read' || step.id === 'choose' ? { ...step,
        state: status === 'UNKNOWN' ? 'UNKNOWN' : 'CANCELLED' } : step) });
    const updated = await tx.learningCompanionTurn.updateMany({ where: { id: origin.id, ownerId: actorId,
      conversationId, status: 'COMPLETED', revision: origin.revision }, data: {
      result: operatorJson({ ...(record(origin.result) ? origin.result : {}), composition: next }), revision: { increment: 1 },
    } });
    if (!updated.count) return undefined;
    return { turnId: next.id, revision: next.revision };
  }

  async cancelTurn(actor: TaskActor, conversationId: string, turnId: string, input: CancelCompanionTurnRequest): Promise<CompanionTurnView> {
    validRole(actor);
    const parsed = cancelCompanionTurnRequestSchema.safeParse(input);
    if (!parsed.success) throw operatorError('INVALID_INPUT', 400);
    const request = parsed.data;
    const hash = personalFingerprint({ action: 'cancel', conversationId, turnId, request });
    const candidate = await this.prisma.learningCompanionTurn.findFirst({ where: { id: turnId, conversationId, ownerId: actor.userId } });
    const candidateResult = candidate && record(candidate.result) ? candidate.result : undefined;
    const priorReceipt = candidate && record(candidate.cancelReceipt) ? candidate.cancelReceipt : undefined;
    const replay = priorReceipt?.requestId === request.requestId;
    if (replay && priorReceipt?.hash !== hash) throw operatorError('REQUEST_MISMATCH');
    if (candidate && !replay && !['COMPLETED', 'FAILED', 'CANCELLED', 'UNKNOWN'].includes(candidate.status)) {
      const currentConversation = await this.getOwnedConversation(actor, conversationId);
      if (currentConversation.revision !== request.expectedRevision) throw operatorError('STALE_TASK');
    }
    if (isCloneActionResult(candidateResult) && !replay) {
      const conversation = await this.getOwnedConversation(actor, conversationId);
      if (conversation.revision !== request.expectedRevision) throw operatorError('STALE_TASK', 409);
      await this.revokeCloneProposal(actor.userId, turnId, request.requestId, actor.traceId);
    }
    let reconciliation: CompanionTurnReconciliation | undefined;
    if (candidate?.status === 'RUNNING' && !replay) {
      const fenced = await this.prisma.$transaction(async (tx) => {
        await operatorAdmissionLock(tx);
        const conversation = await this.lockConversation(tx, conversationId);
        if (conversation.ownerId !== actor.userId) throw operatorError('NOT_FOUND', 404);
        if (conversation.revision !== request.expectedRevision) throw operatorError('STALE_TASK');
        const turn = await lockCompanionTurn(tx, turnId);
        if (turn.ownerId !== actor.userId || turn.conversationId !== conversationId) throw operatorError('NOT_FOUND', 404);
        return this.fenceRunningTurn(tx, turn);
      });
      if (fenced) {
        this.abort(turnId);
        reconciliation = await this.reconcileTurnDispatch(fenced);
      }
    }
    const { row, abort } = await this.prisma.$transaction(async (tx) => {
      await operatorAdmissionLock(tx);
      const conversation = await this.lockConversation(tx, conversationId);
      if (conversation.ownerId !== actor.userId) throw operatorError('NOT_FOUND', 404);
      const turn = await lockCompanionTurn(tx, turnId);
      if (turn.conversationId !== conversationId || turn.ownerId !== actor.userId) throw operatorError('NOT_FOUND', 404);
      const receipt = record(turn.cancelReceipt) ? turn.cancelReceipt : undefined;
      if (receipt && receipt.requestId === request.requestId) {
        if (receipt.hash !== hash) throw operatorError('REQUEST_MISMATCH');
        return { row: turn, abort: false };
      }
      if (turn.status === 'UNKNOWN') return { row: turn, abort: false };
      if (turn.status === 'RUNNING' && !reconciliation) throw operatorError('STALE_TASK');
      if (turn.status !== 'COMPLETED' && turn.status !== 'FAILED' && turn.status !== 'CANCELLED' && turn.status !== 'UNKNOWN') {
        if (!reconciliation && conversation.revision !== request.expectedRevision) throw operatorError('STALE_TASK');
        const reconciled = this.reconciledTurnDispatch(turn, reconciliation);
        const unified = record(turn.input) && record(turn.input.unified) ? turn.input.unified : undefined;
        const runId = typeof unified?.runId === 'string' ? unified.runId : undefined;
        const queuedRunCancellation = turn.status === 'QUEUED' && runId
          ? await this.unified?.ledger.cancelQueuedRunIn(tx, { runId, turnId: turn.id, ownerId: turn.ownerId,
            conversationId: turn.conversationId, ...(typeof unified?.sessionId === 'string' ? { sessionId: unified.sessionId } : {}) })
          : undefined;
        const queuedUnified = turn.status === 'QUEUED' && runId !== undefined;
        const uncertain = queuedUnified ? queuedRunCancellation?.status !== 'CANCELLED'
          : turn.status === 'RUNNING' && reconciled.dispatchState !== 'NOT_SENT';
        const status = uncertain ? 'UNKNOWN' : 'CANCELLED';
        const dispatchState = uncertain ? 'UNKNOWN' : queuedRunCancellation?.dispatchState ?? reconciled.dispatchState;
        const journal = reconciled.journal;
        const nextJournal = journal;
        const parentRef = await this.settleCancelledFollowupComposition(tx, actor.userId, conversationId, turn, status);
        const updated = await tx.learningCompanionTurn.update({ where: { id: turn.id }, data: {
          status, revision: { increment: 1 }, reason: uncertain ? 'UNKNOWN_OUTCOME' : 'CANCELLED',
          dispatchState,
          ...(nextJournal ? { usageJournal: operatorJson(nextJournal) } : {}),
          ...(uncertain ? { input: Prisma.DbNull, result: Prisma.DbNull, cancelReceipt: Prisma.DbNull }
            : { cancelReceipt: operatorJson({ requestId: request.requestId, hash }) }),
          ...(!uncertain && parentRef ? { input: operatorJson({ ...(record(turn.input) ? turn.input : {}), compositionRef: parentRef }) } : {}),
          ...(turn.status === 'RUNNING' ? { workerSlot: null, leaseUntil: null, leaseToken: { increment: 1 } } : {}),
        } });
        await tx.learningCompanionConversation.update({ where: { id: conversation.id }, data: { revision: { increment: 1 } } });
        return { row: updated, abort: turn.status === 'RUNNING' };
      }
      if (conversation.revision !== request.expectedRevision) throw operatorError('STALE_TASK');
      const result = record(turn.result) ? turn.result : undefined;
      const pendingIntent = result && record(result.pendingIntent) ? result.pendingIntent : undefined;
      const terminalResult = pendingIntent && pendingIntent.status !== 'TERMINAL_CANCELLED'
        ? operatorJson({ ...result, pendingIntent: { ...pendingIntent, status: 'TERMINAL_CANCELLED',
          stateRevision: Number(pendingIntent.stateRevision) + 1 } })
        : undefined;
      const updated = await tx.learningCompanionTurn.update({ where: { id: turn.id }, data: {
        ...(terminalResult ? { result: terminalResult, revision: { increment: 1 } } : {}),
        cancelReceipt: operatorJson({ requestId: request.requestId, hash }),
      } });
      if (terminalResult) await tx.learningCompanionConversation.update({ where: { id: conversation.id }, data: { revision: { increment: 1 } } });
      return { row: updated, abort: false };
    }, { timeout: 15_000 });
    if (abort) this.abort(turnId);
    const conversation = await this.getOwnedConversation(actor, conversationId);
    return this.readTurnView(row, conversation.status);
  }

  async deleteConversation(actor: TaskActor, id: string): Promise<CompanionConversationView> {
    validRole(actor);
    if (!UUID_PATTERN.test(id)) throw operatorError('INVALID_INPUT', 400);
    await this.getOwnedConversation(actor, id);
    const revokedCloneTurnIds = new Set<string>();
    const confirmedCloneTurnIds = new Set<string>();
    const revokeCloneTurns = async (turns: LearningCompanionTurn[]) => {
      for (const turn of turns) {
        if (revokedCloneTurnIds.has(turn.id) || !isCloneActionResult(turn.result)
          && !readCompanionRecoveryLocator(turn.usageJournal)?.nativeCloneTurnId) continue;
        const revoke = await this.revokeCloneProposal(actor.userId, turn.id, turn.id, actor.traceId, true);
        if (revoke.status === 'CONFIRMED' && revoke.unresolved) confirmedCloneTurnIds.add(turn.id);
        revokedCloneTurnIds.add(turn.id);
      }
    };
    const completedTurns = await this.prisma.learningCompanionTurn.findMany({ where: {
      conversationId: id, ownerId: actor.userId, status: { in: ['COMPLETED', 'UNKNOWN'] },
    } });
    await revokeCloneTurns(completedTurns);
    const unresolvedLocatorTurnIds = new Set<string>();
    for (const turn of completedTurns) {
      const retention = await this.compositionRecoveryRetention(turn);
      if (retention?.unresolved) unresolvedLocatorTurnIds.add(turn.id);
    }
    let deletion: { conversation: LearningCompanionConversation; runningTurns: LearningCompanionTurn[] };
    while (true) {
      const attempt = await this.prisma.$transaction(async (tx) => {
        await operatorAdmissionLock(tx);
        if (typeof tx.$executeRaw === 'function') {
          await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('learning-research:admission:v1'), hashtext(${actor.userId}))`;
        }
        // Universal lock rank (§10.4): lock affected ResearchTask rows sorted by ID BEFORE conversation/turn/delegation rows
        const affectedResearchTasks = typeof tx.researchTask?.findMany === 'function'
          ? await tx.researchTask.findMany({
              where: {
                ownerId: actor.userId,
                conversationId: id,
                OR: [
                  { status: { in: ['QUEUED', 'PLANNING', 'COLLECTING', 'VERIFYING', 'SYNTHESIZING'] } },
                  { handoffStatus: 'PENDING' },
                ],
              },
              select: { id: true, status: true, revision: true, workflowEpoch: true, handoffStatus: true },
              orderBy: { id: 'asc' },
            })
          : [];
        for (const rt of affectedResearchTasks) {
          if (typeof tx.$queryRaw === 'function') {
            await tx.$queryRaw`SELECT id FROM research_tasks WHERE id = ${rt.id} FOR UPDATE`;
          }
        }
        const conversation = await this.lockConversation(tx, id);
        if (conversation.ownerId !== actor.userId) throw operatorError('NOT_FOUND', 404);
        if (conversation.status === 'DELETED') return { conversation, runningTurns: [] as LearningCompanionTurn[] };
        const rows = await tx.learningCompanionTurn.findMany({ where: { conversationId: id, ownerId: actor.userId,
          status: { in: [...TURN_PAYLOAD_STATUSES, 'COMPLETED'] } } });
        const turnIds = rows.map((r) => r.id).sort();
        if (turnIds.length && typeof tx.$queryRaw === 'function') {
          await tx.$queryRaw`SELECT id FROM learning_companion_turns WHERE "conversationId" = ${id} AND "ownerId" = ${actor.userId} AND id = ANY(${turnIds}) ORDER BY id FOR UPDATE`;
        }
        const lockedTurns = turnIds.length
          ? await tx.learningCompanionTurn.findMany({ where: { id: { in: turnIds }, ownerId: actor.userId }, orderBy: { id: 'asc' } })
          : [];
        const statusById = new Map(rows.map((r) => [r.id, r.status]));
        const turns: Array<{ listedStatus: string; turn: LearningCompanionTurn }> = lockedTurns.map((turn) => ({
          listedStatus: statusById.get(turn.id) ?? turn.status,
          turn,
        }));
        const pendingRevocations = turns.filter(({ turn }) => isCloneActionResult(turn.result) && !revokedCloneTurnIds.has(turn.id))
          .map(({ turn }) => turn);
        if (pendingRevocations.length) return { pendingRevocations };

        const now = new Date();
        const runningTurns: LearningCompanionTurn[] = [];
        for (const { listedStatus, turn } of turns) {
          if (confirmedCloneTurnIds.has(turn.id)) {
            // Owner confirmation is durable; retain its locator until readback resolves the effect.
            const locatorJournal = attachCompanionRecoveryLocator(record(turn.usageJournal) ? turn.usageJournal : {}, {
              version: 1, originTurnId: turn.id, nativeCloneTurnId: turn.id,
            });
            await tx.learningCompanionTurn.update({ where: { id: turn.id }, data: {
              status: 'UNKNOWN', reason: 'UNKNOWN_OUTCOME', revision: { increment: 1 },
              usageJournal: operatorJson(locatorJournal),
            } });
            continue;
          }
          if (unresolvedLocatorTurnIds.has(turn.id)) {
            await tx.learningCompanionTurn.update({ where: { id: turn.id }, data: {
              status: 'UNKNOWN', reason: 'UNKNOWN_OUTCOME', revision: { increment: 1 },
            } });
            continue;
          }
          if (turn.status === 'UNKNOWN' || turn.status === 'COMPLETED' && listedStatus === 'COMPLETED') continue;
          if (turn.status === 'RUNNING') {
            const journal = parseBudgetJournal(turn.usageJournal);
            const stagedJournal = journal ? withJournalDispatchState(journal, 'UNKNOWN') : undefined;
            const updated = await tx.learningCompanionTurn.updateMany({ where: { id: turn.id, ownerId: actor.userId,
              writerGeneration: turn.writerGeneration, leaseToken: turn.leaseToken, status: 'RUNNING' }, data: {
              status: 'UNKNOWN', revision: { increment: 1 }, reason: 'UNKNOWN_OUTCOME', dispatchState: 'UNKNOWN',
              ...(stagedJournal ? { usageJournal: operatorJson(stagedJournal) } : {}),
              input: Prisma.DbNull, result: Prisma.DbNull, workerSlot: null, leaseUntil: null, leaseToken: { increment: 1 },
            } });
            if (updated.count) {
              const snapshot = await tx.learningCompanionTurn.findUnique({ where: { id: turn.id } });
              if (snapshot) runningTurns.push(snapshot);
            }
          } else {
            await tx.learningCompanionTurn.update({ where: { id: turn.id }, data: {
              status: 'CANCELLED', revision: { increment: 1 }, reason: 'DELETED',
              input: Prisma.DbNull, result: Prisma.DbNull, workerSlot: null, leaseUntil: null, leaseToken: { increment: 1 },
            } });
          }
        }
        // Soft-delete cascade (§10.4): revoke pending proposals, fence/cancel active delegated children,
        // and suppress pending JOIN while preserving terminal reports & accounting journals.
        if (typeof tx.researchDelegation?.updateMany === 'function') {
          await tx.researchDelegation.updateMany({
            where: { ownerId: actor.userId, conversationId: id, state: 'PROPOSED' },
            data: { state: 'REVOKED', revision: { increment: 1 } },
          });
        }
        for (const rt of affectedResearchTasks) {
          const isActive = ['QUEUED', 'PLANNING', 'COLLECTING', 'VERIFYING', 'SYNTHESIZING'].includes(rt.status);
          if (isActive) {
            await tx.researchTask.updateMany({
              where: { id: rt.id, ownerId: actor.userId, revision: rt.revision, workflowEpoch: rt.workflowEpoch },
              data: {
                status: 'CANCELLED',
                phase: 'TERMINAL',
                reason: 'CONVERSATION_DELETED',
                revision: { increment: 1 },
                workflowEpoch: { increment: 1 },
                leaseUntil: null,
                workerSlot: null,
                handoffStatus: rt.handoffStatus === 'PENDING' ? 'REJECTED' : rt.handoffStatus,
                deliveryReason: rt.handoffStatus === 'PENDING' ? 'RECIPIENT_UNAVAILABLE' : undefined,
              },
            });
          } else if (rt.handoffStatus === 'PENDING') {
            await tx.researchTask.updateMany({
              where: { id: rt.id, ownerId: actor.userId, handoffStatus: 'PENDING', workflowEpoch: rt.workflowEpoch },
              data: {
                handoffStatus: 'REJECTED',
                handoffRevision: { increment: 1 },
                deliveryReason: 'RECIPIENT_UNAVAILABLE',
              },
            });
          }
        }
        await tx.learningCompanionTurn.updateMany({ where: { conversationId: id, ownerId: actor.userId }, data: { input: Prisma.DbNull, result: Prisma.DbNull } });
        await this.scrubUnifiedConversationPayloads(tx, id, actor.userId, now, true);
        const updatedConversation = await tx.learningCompanionConversation.update({ where: { id }, data: {
          status: 'DELETED', revision: { increment: 1 }, payloadExpiresAt: now, workingState: Prisma.DbNull,
        } });
        return { conversation: updatedConversation, runningTurns };
      }, { timeout: 20_000, maxWait: 10_000 });
      if ('pendingRevocations' in attempt && attempt.pendingRevocations) {
        await revokeCloneTurns(attempt.pendingRevocations);
        continue;
      }
      deletion = attempt;
      break;
    }
    const fencedTurns = deletion.runningTurns;
    const reconciliations = new Map<string, CompanionTurnReconciliation>();
    for (const turn of fencedTurns) this.abort(turn.id);
    await Promise.all(fencedTurns.map(async (turn) => reconciliations.set(turn.id, await this.reconcileTurnDispatch(turn))));
    if (reconciliations.size) {
      await this.prisma.$transaction(async (tx) => {
        await operatorAdmissionLock(tx);
        for (const turn of fencedTurns) {
          const current = await lockCompanionTurn(tx, turn.id);
          if (current.status !== 'UNKNOWN' || current.leaseToken !== turn.leaseToken) continue;
          const reconciled = this.reconciledTurnDispatch(current, reconciliations.get(current.id));
          const notSent = reconciled.dispatchState === 'NOT_SENT';
          await tx.learningCompanionTurn.update({ where: { id: current.id }, data: {
            status: notSent ? 'CANCELLED' : 'UNKNOWN', reason: notSent ? 'DELETED' : 'UNKNOWN_OUTCOME',
            dispatchState: notSent ? 'NOT_SENT' : 'UNKNOWN', ...(reconciled.journal ? { usageJournal: operatorJson(reconciled.journal) } : {}),
            revision: { increment: 1 },
          } });
        }
      }, { timeout: 15_000 });
    }
    const { conversation } = deletion;
    const revocation = await this.attachments.revokeConversation(actor.userId, id, actor.traceId).catch(() => undefined);
    const view = await this.conversationView(conversation, actor);
    return companionConversationViewSchema.parse({ ...view,
      attachmentPurgePending: !revocation || revocation.purgePendingCount > 0 });
  }

  private async expireConversation(tx: PrismaTypes.TransactionClient, conversation: LearningCompanionConversation, now: Date, writerGeneration: number,
    reconciliations: Map<string, CompanionTurnReconciliation> = new Map()) {
    if (conversation.status !== 'ACTIVE' || conversation.payloadExpiresAt > now) return false;
    const turns = await tx.learningCompanionTurn.findMany({ where: { conversationId: conversation.id, writerGeneration, status: { in: [...TURN_PAYLOAD_STATUSES] } } });
    for (const turn of turns) {
      const reconciled = this.reconciledTurnDispatch(turn, reconciliations.get(turn.id));
      const uncertain = turn.status === 'RUNNING' && reconciled.dispatchState !== 'NOT_SENT';
      const nextJournal = reconciled.journal;
      await tx.learningCompanionTurn.updateMany({ where: { id: turn.id, writerGeneration, leaseToken: turn.leaseToken }, data: {
        status: uncertain ? 'UNKNOWN' : 'CANCELLED', revision: { increment: 1 }, reason: uncertain ? 'UNKNOWN_OUTCOME' : 'EXPIRED',
        dispatchState: uncertain ? 'UNKNOWN' : reconciled.dispatchState,
        ...(nextJournal ? { usageJournal: operatorJson(nextJournal) } : {}),
        input: Prisma.DbNull, result: Prisma.DbNull, workerSlot: null, leaseUntil: null, leaseToken: { increment: 1 },
      } });
    }
    await tx.learningCompanionTurn.updateMany({ where: { conversationId: conversation.id, writerGeneration }, data: { input: Prisma.DbNull, result: Prisma.DbNull } });
    await this.scrubUnifiedConversationPayloads(tx, conversation.id, conversation.ownerId, now, true);
    await tx.learningCompanionConversation.update({ where: { id: conversation.id }, data: {
      status: 'EXPIRED', revision: { increment: 1 }, workingState: Prisma.DbNull,
    } });
    return true;
  }

  private async scrubUnifiedConversationPayloads(
    tx: PrismaTypes.TransactionClient,
    conversationId: string,
    ownerId: string,
    now: Date,
    cancelActive: boolean,
  ) {
    if (typeof tx.aiUnifiedRun?.findMany === 'function') {
      const runs = await tx.aiUnifiedRun.findMany({
        where: { conversationId, ownerId },
        select: { id: true, status: true },
      });
      const runIds = runs.map((r) => r.id);
      if (runIds.length && typeof tx.aiRunStepReservation?.updateMany === 'function') {
        await tx.aiRunStepReservation.updateMany({
          where: { runId: { in: runIds }, inputSnapshot: { not: Prisma.DbNull } },
          data: { inputSnapshot: Prisma.DbNull },
        });
      }
      if (cancelActive) {
        await tx.aiUnifiedRun.updateMany({
          where: { conversationId, ownerId, status: { in: ['QUEUED', 'RUNNING'] } },
          data: { status: 'CANCELLED', tombstonedAt: now, contextPacket: Prisma.DbNull, revision: { increment: 1 }, workflowEpoch: { increment: 1 } },
        });
      }
      await tx.aiUnifiedRun.updateMany({
        where: { conversationId, ownerId, OR: [{ tombstonedAt: null }, { contextPacket: { not: Prisma.DbNull } }] },
        data: { tombstonedAt: now, contextPacket: Prisma.DbNull },
      });
    }
    if (typeof tx.aiStudySession?.updateMany === 'function') {
      await tx.aiStudySession.updateMany({
        where: { conversationId, ownerId },
        data: {
          ...(cancelActive ? { status: 'CANCELLED' } : {}),
          tombstonedAt: now,
          goal: null,
          sourceRefs: Prisma.DbNull,
          studyState: Prisma.DbNull,
          question: Prisma.DbNull,
          openQuestionId: null,
          feedback: null,
          hint: null,
          explanation: null,
          summary: null,
          pendingTurnId: null,
          revision: { increment: 1 },
          writerGeneration: { increment: 1 },
        },
      });
    }
    if (typeof tx.aiLearnerMemory?.updateMany === 'function') {
      await tx.aiLearnerMemory.updateMany({
        where: { conversationId, ownerId, tombstonedAt: null },
        data: { observation: null, topic: '', tombstonedAt: now, revision: { increment: 1 } },
      });
    }
    if (typeof tx.aiChildTask?.updateMany === 'function') {
      if (cancelActive) {
        await tx.aiChildTask.updateMany({
          where: { conversationId, ownerId, status: { in: ['QUEUED', 'RUNNING'] } },
          data: {
            status: 'CANCELLED',
            tombstonedAt: now,
            result: Prisma.DbNull,
            leaseUntil: null,
            leaseToken: { increment: 1 },
            revision: { increment: 1 },
            workflowEpoch: { increment: 1 },
          },
        });
      }
      await tx.aiChildTask.updateMany({
        where: { conversationId, ownerId, OR: [{ tombstonedAt: null }, { result: { not: Prisma.DbNull } }] },
        data: { tombstonedAt: now, result: Prisma.DbNull, leaseUntil: null },
      });
    }
    if (typeof tx.aiUnifiedArtifact?.updateMany === 'function') {
      await tx.aiUnifiedArtifact.updateMany({
        where: { conversationId, ownerId, OR: [{ tombstonedAt: null }, { payload: { not: Prisma.DbNull } }, { sourceRefs: { not: Prisma.DbNull } }] },
        data: { status: 'DELETED', tombstonedAt: now, payload: Prisma.DbNull, sourceRefs: Prisma.DbNull, revision: { increment: 1 } },
      });
    }
  }

  private async expireConversationIfDue(actor: TaskActor, id: string, now: Date) {
    const preflight = await this.prisma.$transaction(async (tx) => {
      await operatorAdmissionLock(tx);
      const conversation = await this.lockConversation(tx, id);
      if (conversation.ownerId !== actor.userId) throw operatorError('NOT_FOUND', 404);
      if (conversation.status !== 'ACTIVE' || conversation.payloadExpiresAt > now) return { due: false, turns: [] as LearningCompanionTurn[] };
      let writerGeneration: number;
      try { writerGeneration = await this.activeGeneration(tx); } catch { return { due: false, turns: [] as LearningCompanionTurn[] }; }
      const running = await tx.learningCompanionTurn.findMany({ where: { conversationId: id, ownerId: actor.userId,
        writerGeneration, status: 'RUNNING' } });
      const fenced: LearningCompanionTurn[] = [];
      for (const turn of running) {
        const snapshot = await this.fenceRunningTurn(tx, turn);
        if (snapshot) fenced.push(snapshot);
      }
      return { due: true, turns: fenced };
    });
    if (!preflight.due) return;
    const snapshots = preflight.turns;
    const reconciliations = new Map<string, CompanionTurnReconciliation>();
    for (const turn of snapshots) this.abort(turn.id);
    await Promise.all(snapshots.map(async (turn) => reconciliations.set(turn.id, await this.reconcileTurnDispatch(turn))));
    await this.prisma.$transaction(async (tx) => {
      await operatorAdmissionLock(tx);
      let generation: number;
      try { generation = await this.activeGeneration(tx); } catch { return; }
      const conversation = await this.lockConversation(tx, id);
      if (conversation.ownerId !== actor.userId) throw operatorError('NOT_FOUND', 404);
      await this.expireConversation(tx, conversation, now, generation, reconciliations);
    });
  }

  async cleanupExpired(now = new Date(), limit = 10): Promise<{ expiredConversations: number; purgedPayloads: number; purgedMetadata: number; releasedSlots: number }> {
    if (!Number.isFinite(now.getTime()) || !Number.isSafeInteger(limit) || limit < 1 || limit > 1000) throw operatorError('INVALID_INPUT', 400);
    const unifiedProfile = await this.unified?.consentProfile().catch(() => undefined);
    const preflight = await this.prisma.$transaction(async (tx) => {
      await operatorAdmissionLock(tx);
      const authority = await tx.aiRuntimeAuthority.findUnique({ where: { id: 'ai' } });
      if (!authority || authority.state !== 'ACTIVE' || !Number.isSafeInteger(authority.generation)) return undefined;
      const expired = await tx.learningCompanionConversation.findMany({ where: { status: 'ACTIVE', payloadExpiresAt: { lte: now } }, take: limit });
      const fenced = new Map<string, LearningCompanionTurn>();
      for (const candidate of expired) {
        const conversation = await this.lockConversation(tx, candidate.id);
        if (conversation.status !== 'ACTIVE' || conversation.payloadExpiresAt > now) continue;
        const running = await tx.learningCompanionTurn.findMany({ where: { conversationId: conversation.id,
          writerGeneration: authority.generation, status: 'RUNNING' } });
        for (const row of running) {
          if (fenced.has(row.id)) continue;
          const turn = await lockCompanionTurn(tx, row.id);
          const snapshot = await this.fenceRunningTurn(tx, turn);
          if (snapshot) fenced.set(snapshot.id, snapshot);
        }
      }
      const stale = await tx.learningCompanionTurn.findMany({ where: { writerGeneration: authority.generation, status: 'RUNNING',
        workerSlot: { not: null }, leaseUntil: { lte: now } }, take: 2 });
      for (const row of stale) {
        if (fenced.has(row.id)) continue;
        const turn = await lockCompanionTurn(tx, row.id);
        if (turn.writerGeneration !== authority.generation || !turn.workerSlot || !turn.leaseUntil || turn.leaseUntil > now) continue;
        const snapshot = await this.fenceRunningTurn(tx, turn);
        if (snapshot) fenced.set(snapshot.id, snapshot);
      }
      return { writerGeneration: authority.generation, turns: [...fenced.values()] };
    }, { timeout: 15_000 });
    if (!preflight) {
      return { expiredConversations: 0, purgedPayloads: 0, purgedMetadata: 0, releasedSlots: 0 };
    }
    const toReconcile = preflight.turns;
    for (const turn of toReconcile) this.abort(turn.id);
    const reconciliations = new Map<string, CompanionTurnReconciliation>();
    await Promise.all(toReconcile.map(async (turn) => reconciliations.set(turn.id, await this.reconcileTurnDispatch(turn))));
    const metadataCandidates = await this.prisma.learningCompanionConversation.findMany({ where: {
      status: { in: ['DELETED', 'EXPIRED'] }, metadataExpiresAt: { lte: now },
    }, take: limit, select: { id: true, revision: true } });
    const metadataSnapshots = new Map<string, { revision: number; turns: Map<string, {
      revision: number; ownerId: string; status: string; dispatchState: string; retention?: CompositionRecoveryRetention;
    }> }>();
    for (const candidate of metadataCandidates) {
      const turns = await this.prisma.learningCompanionTurn.findMany({ where: { conversationId: candidate.id } });
      const snapshots = new Map<string, { revision: number; ownerId: string; status: string; dispatchState: string;
        retention?: CompositionRecoveryRetention }>();
      for (const turn of turns) snapshots.set(turn.id, { revision: turn.revision, ownerId: turn.ownerId,
        status: turn.status, dispatchState: turn.dispatchState, retention: await this.compositionRecoveryRetention(turn) });
      metadataSnapshots.set(candidate.id, { revision: candidate.revision, turns: snapshots });
    }
    const result = await this.prisma.$transaction(async (tx) => {
      await operatorAdmissionLock(tx);
      const authority = await tx.aiRuntimeAuthority.findUnique({ where: { id: 'ai' } });
      if (!authority || authority.state !== 'ACTIVE' || !Number.isSafeInteger(authority.generation)) {
        return { expiredConversations: 0, purgedPayloads: 0, purgedMetadata: 0, releasedSlots: 0 };
      }
      const writerGeneration = authority.generation;
      let expiredConversations = 0;
      let purgedPayloads = 0;
      let purgedMetadata = 0;
      let releasedSlots = 0;
      const expired = await tx.learningCompanionConversation.findMany({ where: { status: 'ACTIVE', payloadExpiresAt: { lte: now } }, take: limit });
      for (const candidate of expired) {
        const conversation = await this.lockConversation(tx, candidate.id);
        if (await this.expireConversation(tx, conversation, now, writerGeneration, reconciliations)) expiredConversations++;
      }
      const payloadRows = await tx.learningCompanionTurn.findMany({ where: { writerGeneration, payloadExpiresAt: { lte: now },
        OR: [{ input: { not: Prisma.DbNull } }, { result: { not: Prisma.DbNull } }] }, take: limit, select: { id: true } });
      if (payloadRows.length) {
        await tx.learningCompanionTurn.updateMany({ where: { id: { in: payloadRows.map((row) => row.id) }, writerGeneration }, data: { input: Prisma.DbNull, result: Prisma.DbNull } });
        purgedPayloads = payloadRows.length;
      }
      if (typeof tx.aiLearnerPreference?.updateMany === 'function') {
        await tx.aiLearnerPreference.updateMany({
          where: { expiresAt: { lte: now }, OR: [{ tombstonedAt: null }, { value: { not: Prisma.DbNull } }] },
          data: { tombstonedAt: now, value: Prisma.DbNull, revision: { increment: 1 } },
        });
      }
      if (typeof tx.aiUnifiedRun?.updateMany === 'function') {
        await tx.aiUnifiedRun.updateMany({
          where: { payloadExpiresAt: { lte: now }, OR: [{ tombstonedAt: null }, { contextPacket: { not: Prisma.DbNull } }] },
          data: { tombstonedAt: now, contextPacket: Prisma.DbNull },
        });
      }
      if (typeof tx.aiStudySession?.updateMany === 'function') {
        await tx.aiStudySession.updateMany({
          where: { payloadExpiresAt: { lte: now }, tombstonedAt: null },
          data: { status: 'EXPIRED', tombstonedAt: now, goal: null, sourceRefs: Prisma.DbNull, studyState: Prisma.DbNull, question: Prisma.DbNull, openQuestionId: null, feedback: null, hint: null, explanation: null, summary: null, pendingTurnId: null },
        });
      }
      if (typeof tx.aiLearnerMemory?.updateMany === 'function') {
        await tx.aiLearnerMemory.updateMany({
          where: { expiresAt: { lte: now }, tombstonedAt: null },
          data: { observation: null, topic: '', tombstonedAt: now, revision: { increment: 1 } },
        });
      }
      if (typeof tx.aiChildTask?.updateMany === 'function') {
        await tx.aiChildTask.updateMany({
          where: { payloadExpiresAt: { lte: now }, OR: [{ tombstonedAt: null }, { result: { not: Prisma.DbNull } }] },
          data: { tombstonedAt: now, result: Prisma.DbNull, leaseUntil: null },
        });
      }
      if (typeof tx.aiUnifiedArtifact?.updateMany === 'function') {
        await tx.aiUnifiedArtifact.updateMany({
          where: { payloadExpiresAt: { lte: now }, OR: [{ tombstonedAt: null }, { payload: { not: Prisma.DbNull } }, { sourceRefs: { not: Prisma.DbNull } }] },
          data: { status: 'EXPIRED', tombstonedAt: now, payload: Prisma.DbNull, sourceRefs: Prisma.DbNull },
        });
      }
      for (const candidate of metadataCandidates) {
        const snapshot = metadataSnapshots.get(candidate.id);
        if (!snapshot) continue;
        const conversation = await this.lockConversation(tx, candidate.id);
        if (!['DELETED', 'EXPIRED'].includes(conversation.status) || conversation.metadataExpiresAt > now
          || conversation.revision !== snapshot.revision) continue;
        const listedTurns = await tx.learningCompanionTurn.findMany({ where: { conversationId: conversation.id },
          orderBy: { id: 'asc' }, select: { id: true } });
        const turns: LearningCompanionTurn[] = [];
        for (const listed of listedTurns) turns.push(await lockCompanionTurn(tx, listed.id));
        let retain = false;
        for (const row of turns) {
          const prior = snapshot.turns.get(row.id);
          if (!prior || prior.revision !== row.revision || prior.ownerId !== row.ownerId || prior.status !== row.status
            || prior.dispatchState !== row.dispatchState) { retain = true; break; }
          const journal = record(row.usageJournal) ? row.usageJournal : undefined;
          const hasLocator = Boolean(journal && Object.hasOwn(journal, 'recoveryLocator'));
          if (row.status === 'UNKNOWN' && (!hasLocator || row.dispatchState === 'UNKNOWN')) { retain = true; break; }
          if (!hasLocator) continue;
          const locator = readCompanionRecoveryLocator(row.usageJournal);
          if (!locator || prior.retention?.unresolved || prior.retention?.locatorHash !== serviceBodyHash(locator)) { retain = true; break; }
          if (locator.childTaskId) {
            let child: Awaited<ReturnType<typeof lockOperatorTask>> | undefined;
            try { child = await lockOperatorTask(tx, locator.childTaskId); } catch { child = undefined; }
            const childSnapshot = prior.retention.child;
            if (!childSnapshot || !child || child.ownerId !== row.ownerId || child.id !== childSnapshot.taskId
              || child.taskRevision !== childSnapshot.taskRevision || child.status !== childSnapshot.status
              || child.currentOperationId !== childSnapshot.currentOperationId) { retain = true; break; }
          }
        }
        if (retain) continue;
        const deleted = await tx.learningCompanionConversation.deleteMany({ where: { id: conversation.id,
          status: { in: ['DELETED', 'EXPIRED'] }, metadataExpiresAt: { lte: now }, revision: conversation.revision } });
        purgedMetadata += deleted.count;
      }
      const staleTurns = await tx.learningCompanionTurn.findMany({ where: { writerGeneration, status: 'RUNNING', workerSlot: { not: null }, leaseUntil: { lte: now } }, take: 2 });
      for (const candidate of staleTurns) {
        const turn = await lockCompanionTurn(tx, candidate.id);
        if (turn.writerGeneration !== writerGeneration || !turn.workerSlot || !turn.leaseUntil || turn.leaseUntil > now) continue;
        const expiredPayload = turn.payloadExpiresAt <= now;
        const reconciled = this.reconciledTurnDispatch(turn, reconciliations.get(turn.id));
        const uncertain = reconciled.dispatchState !== 'NOT_SENT';
        const parent = await tx.learningCompanionConversation.findUnique({ where: { id: turn.conversationId }, select: { status: true } });
        const fallbackJournal = isCompanionFallbackJournalV3(reconciled.journal) ? reconciled.journal : undefined;
        const activeBackup = fallbackJournal?.backupRequests.find((request) => request.requestId === fallbackJournal.inferenceFallback.activeRequestId);
        const backupAbsenceProven = fallbackJournal?.inferenceFallback.state === 'RUNNING' && activeBackup?.dispatchCertainty === 'NOT_SENT'
          && activeBackup.attemptIds.length === 0 && activeBackup.reservedUsdMicros === '0' && activeBackup.actualUsdMicros === '0';
        const canRequeue = !expiredPayload && parent?.status === 'ACTIVE' && (!uncertain || backupAbsenceProven);
        const readCheckpoint = uncertain && !expiredPayload && parent?.status === 'ACTIVE' ? storedReadCheckpoint(turn.result) : undefined;
        const nextJournal = reconciled.journal;
        const composition = canRequeue ? storedComposition(turn.result) : undefined;
        const settledComposition = composition?.activeStartedAt === undefined ? undefined
          : settleCompositionActiveSegment(composition, Math.min(now.getTime(), turn.leaseUntil.getTime()))
            ?? agentCompositionV1Schema.parse({ ...composition, revision: composition.revision + 1, status: 'PARTIAL', activeStartedAt: undefined,
              budget: { ...composition.budget, activeUsedMs: 120_000 } });
        await tx.learningCompanionTurn.updateMany({ where: { id: turn.id, writerGeneration, leaseToken: turn.leaseToken, workerSlot: turn.workerSlot }, data: {
          status: canRequeue ? 'QUEUED' : uncertain ? 'UNKNOWN' : 'CANCELLED',
          ...(!canRequeue ? { reason: uncertain ? 'UNKNOWN_OUTCOME' : expiredPayload ? 'EXPIRED' : 'DELETED' } : {}),
          dispatchState: uncertain ? 'UNKNOWN' : reconciled.dispatchState,
          ...(nextJournal ? { usageJournal: operatorJson(nextJournal) } : {}),
          ...(settledComposition && record(turn.result) ? { result: operatorJson({ ...turn.result, composition: settledComposition }) } : {}),
          ...(expiredPayload || parent?.status !== 'ACTIVE'
            ? { input: Prisma.DbNull, result: Prisma.DbNull, cancelReceipt: Prisma.DbNull }
            : uncertain && !backupAbsenceProven ? { input: Prisma.DbNull, result: readCheckpoint ? operatorJson({ readCheckpoint }) : Prisma.DbNull,
              cancelReceipt: Prisma.DbNull } : {}),
          workerSlot: null, leaseUntil: null, leaseToken: { increment: 1 }, revision: { increment: 1 },
        } });
        if (!canRequeue) {
          await this.closeUnifiedRunInTx(tx, turn.id, writerGeneration, uncertain ? 'UNKNOWN' : 'FAILED');
        }
        releasedSlots++;
      }
      const enabled = this.config.enabled && this.config.mode !== 'OFF' && this.config.profileVersion && this.config.termsVersion;
      const queued = { writerGeneration, status: 'QUEUED', dispatchState: 'NOT_SENT' };
      const failed = { status: 'FAILED', revision: { increment: 1 }, workerSlot: null, leaseUntil: null, leaseToken: { increment: 1 } };
      const stale = (profileVersion: string, termsVersion: string) => ({
        OR: [{ profileVersion: { not: profileVersion } }, { termsVersion: { not: termsVersion } }],
      });
      await tx.learningCompanionTurn.updateMany({ where: { ...queued, conversation: { engineVersion: { not: 'UNIFIED_V1' },
        ...(enabled ? stale(this.config.profileVersion!, this.config.termsVersion!) : {}) } },
        data: { ...failed, reason: enabled ? 'CONSENT_STALE' : 'PROVIDER_DISABLED' } });
      // A transient route lookup failure cannot prove that a queued learner's consent changed.
      if (unifiedProfile && this.unified) {
        const staleTurns = await tx.learningCompanionTurn.findMany({ where: { ...queued, conversation: {
          engineVersion: 'UNIFIED_V1', ...stale(unifiedProfile.profileVersion, unifiedProfile.termsVersion) } },
          select: { id: true, ownerId: true, conversationId: true, input: true, revision: true }, take: limit });
        for (const turn of staleTurns) {
          const binding = record(turn.input) && record(turn.input.unified) ? turn.input.unified : undefined;
          if (typeof binding?.runId !== 'string') continue;
          const closed = await this.unified.ledger.cancelQueuedRunIn(tx, { runId: binding.runId, turnId: turn.id,
            ownerId: turn.ownerId, conversationId: turn.conversationId, terminalStatus: 'FAILED',
            ...(typeof binding.sessionId === 'string' ? { sessionId: binding.sessionId } : {}) });
          if (!closed) continue;
          const changed = await tx.learningCompanionTurn.updateMany({ where: { ...queued, id: turn.id, revision: turn.revision },
            data: { ...failed, status: closed.status, dispatchState: closed.dispatchState,
              reason: closed.status === 'UNKNOWN' ? 'UNKNOWN_OUTCOME' : 'CONSENT_STALE' } });
          if (changed.count !== 1) throw operatorError('STALE_TASK');
        }
      }
      return { expiredConversations, purgedPayloads, purgedMetadata, releasedSlots };
    }, { timeout: 20_000 });
    for (const turn of toReconcile) this.abort(turn.id);
    return result;
  }

  async claim(turnId?: string, backgroundJob?: AiBackgroundJob, scopedQualification = false): Promise<CompanionLease | null> {
    await this.refreshRuntimeConfig();
    if (scopedQualification && !backgroundJob) return null;
    if (backgroundJob && (backgroundJob.kind !== 'RUN_COMPANION' || backgroundJob.targetId !== turnId)) return null;
    const profileVersion = this.config.profileVersion;
    const termsVersion = this.config.termsVersion;
    const unifiedProfile = await this.unified?.consentProfile().catch(() => undefined);
    const legacyEnabled = Boolean(this.config.enabled && this.config.mode !== 'OFF' && profileVersion && termsVersion);
    const exactTarget = turnId !== undefined;
    const exactJob = backgroundJob !== undefined;
    if (this.stopping || (!legacyEnabled && !unifiedProfile)) return null;
    const preflight = await this.prisma.$transaction(async (tx) => {
      await operatorAdmissionLock(tx);
      let writerGeneration: number;
      try {
        writerGeneration = await this.activeGeneration(tx);
        if (!allowsBackgroundClaim(await readBackgroundTransportLane(tx), backgroundJob !== undefined)) return undefined;
      } catch { return undefined; }
      const now = new Date();
      const expired = exactTarget || exactJob ? [] : await tx.learningCompanionConversation.findMany({ where: { status: 'ACTIVE', payloadExpiresAt: { lte: now } }, take: 100 });
      const fenced = new Map<string, LearningCompanionTurn>();
      for (const candidate of expired) {
        const conversation = await this.lockConversation(tx, candidate.id);
        if (conversation.status !== 'ACTIVE' || conversation.payloadExpiresAt > now) continue;
        const running = await tx.learningCompanionTurn.findMany({ where: { conversationId: conversation.id, writerGeneration, status: 'RUNNING' } });
        for (const row of running) {
          if (fenced.has(row.id)) continue;
          const turn = await lockCompanionTurn(tx, row.id);
          const snapshot = await this.fenceRunningTurn(tx, turn);
          if (snapshot) fenced.set(snapshot.id, snapshot);
        }
      }
      const stale = exactJob ? [] : await tx.learningCompanionTurn.findMany({ where: { writerGeneration, status: 'RUNNING',
        ...(exactTarget ? { id: turnId } : {}), workerSlot: { not: null }, leaseUntil: { lte: now } }, take: 2 });
      for (const row of stale) {
        if (fenced.has(row.id)) continue;
        const turn = await lockCompanionTurn(tx, row.id);
        if (turn.writerGeneration !== writerGeneration || !turn.workerSlot || !turn.leaseUntil || turn.leaseUntil > now) continue;
        const snapshot = await this.fenceRunningTurn(tx, turn);
        if (snapshot) fenced.set(snapshot.id, snapshot);
      }
      return { turns: [...fenced.values()] };
    });
    if (!preflight) return null;
    const toReconcile = preflight.turns;
    for (const turn of toReconcile) this.abort(turn.id);
    const reconciliations = new Map<string, CompanionTurnReconciliation>();
    await Promise.all(toReconcile.map(async (turn) => reconciliations.set(turn.id, await this.reconcileTurnDispatch(turn))));
    const result = await this.prisma.$transaction(async (tx) => {
      await operatorAdmissionLock(tx);
      const writerGeneration = await this.activeGeneration(tx);
      if (!allowsBackgroundClaim(await readBackgroundTransportLane(tx), backgroundJob !== undefined)) return null;
      const now = new Date();
      const expired = exactTarget || exactJob ? [] : await tx.learningCompanionConversation.findMany({ where: { status: 'ACTIVE', payloadExpiresAt: { lte: now } }, take: 100 });
      for (const candidate of expired) await this.expireConversation(tx, await this.lockConversation(tx, candidate.id), now, writerGeneration, reconciliations);

      const stale = exactJob ? [] : await tx.learningCompanionTurn.findMany({ where: { writerGeneration, status: 'RUNNING',
        ...(exactTarget ? { id: turnId } : {}), workerSlot: { not: null }, leaseUntil: { lte: now } }, take: 2 });
      for (const candidate of stale) {
        const turn = await lockCompanionTurn(tx, candidate.id);
        if (turn.writerGeneration !== writerGeneration || !turn.workerSlot || !turn.leaseUntil || turn.leaseUntil > now) continue;
        const parent = await tx.learningCompanionConversation.findUnique({ where: { id: turn.conversationId }, select: { status: true } });
        const reconciled = this.reconciledTurnDispatch(turn, reconciliations.get(turn.id));
        const canRequeue = reconciled.dispatchState === 'NOT_SENT' && turn.payloadExpiresAt > now && parent?.status === 'ACTIVE';
        const terminalState = reconciled.dispatchState === 'NOT_SENT' ? 'CANCELLED' : 'UNKNOWN';
        const readCheckpoint = terminalState === 'UNKNOWN' && turn.payloadExpiresAt > now && parent?.status === 'ACTIVE'
          ? storedReadCheckpoint(turn.result) : undefined;
        const nextJournal = reconciled.journal;
        const composition = canRequeue ? storedComposition(turn.result) : undefined;
        const settledComposition = composition?.activeStartedAt === undefined ? undefined
          : settleCompositionActiveSegment(composition, Math.min(now.getTime(), turn.leaseUntil.getTime()))
            ?? agentCompositionV1Schema.parse({ ...composition, revision: composition.revision + 1, status: 'PARTIAL', activeStartedAt: undefined,
              budget: { ...composition.budget, activeUsedMs: 120_000 } });
        await tx.learningCompanionTurn.updateMany({ where: { id: turn.id, writerGeneration, leaseToken: turn.leaseToken, workerSlot: turn.workerSlot }, data: {
          status: canRequeue ? 'QUEUED' : terminalState,
          ...(!canRequeue ? { reason: terminalState === 'UNKNOWN' ? 'UNKNOWN_OUTCOME' : 'EXPIRED' } : {}),
          dispatchState: canRequeue ? 'NOT_SENT' : terminalState === 'UNKNOWN' ? 'UNKNOWN' : reconciled.dispatchState,
          ...(nextJournal ? { usageJournal: operatorJson(nextJournal) } : {}),
          ...(settledComposition && record(turn.result) ? { result: operatorJson({ ...turn.result, composition: settledComposition }) } : {}),
          ...(!canRequeue ? { input: Prisma.DbNull, result: readCheckpoint ? operatorJson({ readCheckpoint }) : Prisma.DbNull,
            cancelReceipt: Prisma.DbNull } : {}),
          workerSlot: null, leaseUntil: null, leaseToken: { increment: 1 }, revision: { increment: 1 },
        } });
        if (!canRequeue) {
          await this.closeUnifiedRunInTx(tx, turn.id, writerGeneration, terminalState === 'UNKNOWN' ? 'UNKNOWN' : 'FAILED');
        }
      }

      const authorityCap = await tx.aiRuntimeAuthority?.findUnique?.({
        where: { id: 'ai' },
        select: { capacityPolicy: true, capacityRevision: true },
      });
      const capacityPolicy = loadAuthorityCapacityPolicy(authorityCap);
      const interactiveSlots = authorityCap
        ? capacityPolicy.interactiveReservedSlots
        : Math.min(this.config.maxSlots, 2);
      const busyTasks = await tx.learningOperatorTask.findMany({ where: { writerGeneration, workerSlot: { not: null } },
        select: { workerSlot: true, ownerId: true } });
      const busyTurns = await tx.learningCompanionTurn.findMany({ where: { writerGeneration, workerSlot: { not: null } },
        select: { workerSlot: true, ownerId: true, input: true, conversationId: true,
          conversation: { select: { engineVersion: true } } } });
      const preliminarySlot = Array.from({ length: interactiveSlots }, (_, index) => index + 1)
        .find((slot) => !busyTasks.some((row) => row.workerSlot === slot) && !busyTurns.some((row) => row.workerSlot === slot));
      if (!preliminarySlot) return null;
      const busyOwnerIds = [...new Set([...busyTasks.map((row) => row.ownerId), ...busyTurns
        .filter(row => !isReadOnlyUnifiedCompanionTurn(row)).map((row) => row.ownerId)])];

      const conversationFilter = legacyEnabled && unifiedProfile
        ? {
            status: 'ACTIVE',
            OR: [
              { engineVersion: { not: 'UNIFIED_V1' }, profileVersion: profileVersion!, termsVersion: termsVersion! },
              { engineVersion: 'UNIFIED_V1', profileVersion: unifiedProfile.profileVersion, termsVersion: unifiedProfile.termsVersion },
            ],
          }
        : unifiedProfile
          ? { status: 'ACTIVE', engineVersion: 'UNIFIED_V1', profileVersion: unifiedProfile.profileVersion, termsVersion: unifiedProfile.termsVersion }
          : { status: 'ACTIVE', engineVersion: { not: 'UNIFIED_V1' }, profileVersion: profileVersion!, termsVersion: termsVersion! };
      const turn = await tx.learningCompanionTurn.findFirst({ where: { writerGeneration, status: 'QUEUED', workerSlot: null, payloadExpiresAt: { gt: now },
        ...(scopedQualification ? { id: turnId } : {}),
        ...(busyOwnerIds.length ? { ownerId: { notIn: busyOwnerIds } } : {}),
        conversation: conversationFilter },
        orderBy: [{ acceptedAt: 'asc' }, { id: 'asc' }], select: { id: true, ownerId: true, acceptedAt: true, leaseToken: true, input: true,
          backgroundRevision: true, writerGeneration: true, conversationId: true,
          conversation: { select: { profileVersion: true, engineVersion: true } } } });
      if (!turn) return null;
      const allocatedSlot = authorityCap
        ? await allocateExecutionSlot(tx, {
            lane: 'INTERACTIVE',
            ownerId: turn.ownerId,
            targetId: turn.id,
            targetConversationId: turn.conversationId,
            target: turn,
            policy: { ...capacityPolicy, interactiveReservedSlots: interactiveSlots },
            now,
          })
        : preliminarySlot;
      const workerSlot = allocatedSlot ?? null;
      if (!workerSlot) return null;
      const task = scopedQualification ? null : await tx.learningOperatorTask.findFirst({ where: { writerGeneration, workerSlot: null, expiresAt: { gt: now },
        status: { in: [...OPERATOR_EXECUTING_STATUSES] } }, orderBy: [{ acceptedAt: 'asc' }, { id: 'asc' }] });
      if (task && (task.acceptedAt < turn.acceptedAt || task.acceptedAt.getTime() === turn.acceptedAt.getTime() && task.id.localeCompare(turn.id) < 0)) return null;
      if (turnId && (turn.id !== turnId || backgroundJob && (turn.backgroundRevision !== backgroundJob.targetRevision
        || turn.writerGeneration !== backgroundJob.writerGeneration || turn.conversation.profileVersion !== backgroundJob.profileVersion
        || Date.parse(backgroundJob.expiresAt) <= now.getTime()))) return null;
      if (await tx.learningOperatorTask.findFirst({ where: { writerGeneration, ownerId: turn.ownerId, status: { in: [...OPERATOR_EXECUTING_STATUSES] }, expiresAt: { gt: now } }, select: { id: true } })) return null;
      if (backgroundJob) {
        const outbox = await lockBackgroundJob(tx, backgroundJob);
        if (!outbox || !['PENDING', 'DELIVERED', 'RETRY_WAIT', 'CLAIMED'].includes(outbox.deliveryState ?? '')) return null;
      }

      const claimedCount = await tx.learningCompanionTurn.updateMany({ where: { id: turn.id, writerGeneration,
        leaseToken: turn.leaseToken, workerSlot: null, status: 'QUEUED' }, data: {
        status: 'RUNNING', revision: { increment: 1 }, workerSlot, leaseToken: { increment: 1 },
        heartbeatAt: now, leaseUntil: new Date(now.getTime() + this.config.leaseMs),
      } });
      if (!claimedCount.count) return null;
      const claimed = await tx.learningCompanionTurn.findUniqueOrThrow({ where: { id: turn.id } });
      if (backgroundJob && !await bindBackgroundJob(tx, backgroundJob, claimed.leaseToken)) {
        await tx.learningCompanionTurn.updateMany({ where: { id: claimed.id, writerGeneration, leaseToken: claimed.leaseToken, workerSlot },
          data: { status: 'QUEUED', revision: { decrement: 1 }, workerSlot: null, leaseToken: { increment: 1 },
            heartbeatAt: null, leaseUntil: null } });
        return null;
      }
      return { turnId: claimed.id, conversationId: claimed.conversationId, ownerId: claimed.ownerId,
        leaseToken: claimed.leaseToken, workerSlot, writerGeneration };
    }, { timeout: 15_000 });
    for (const turn of toReconcile) this.abort(turn.id);
    return result;
  }

  async deferBackgroundClaim(lease: CompanionLease, job: AiBackgroundJob, reason: string): Promise<boolean> {
    if (job.kind !== 'RUN_COMPANION' || job.targetId !== lease.turnId) return false;
    return this.prisma.$transaction(async tx => {
      await operatorAdmissionLock(tx);
      const generation = await this.activeGeneration(tx);
      const turn = await lockCompanionTurn(tx, lease.turnId);
      const now = new Date();
      if (generation !== lease.writerGeneration || turn.writerGeneration !== generation || turn.leaseToken !== lease.leaseToken
        || turn.workerSlot !== lease.workerSlot || !turn.leaseUntil || turn.leaseUntil <= now
        || turn.backgroundRevision !== job.targetRevision || turn.payloadExpiresAt <= now
        || Date.parse(job.expiresAt) <= now.getTime() || turn.status !== 'RUNNING') return false;
      const conversation = await tx.learningCompanionConversation.findUnique({ where: { id: turn.conversationId },
        select: { status: true, engineVersion: true, profileVersion: true, termsVersion: true, payloadExpiresAt: true } });
      if (!conversation || conversation.status !== 'ACTIVE' || conversation.profileVersion !== job.profileVersion
        || conversation.payloadExpiresAt <= now) return false;
      const outbox = await lockBackgroundJob(tx, job);
      if (!outbox || outbox.deliveryState !== 'CLAIMED' || outbox.boundLeaseToken !== lease.leaseToken
        || outbox.boundWriterGeneration !== generation || outbox.executionAttempts < 1) return false;
      const run = await tx.aiUnifiedRun.findUnique({ where: { turnId: turn.id },
        select: { id: true, ownerId: true, conversationId: true, purpose: true, status: true, revision: true, workflowEpoch: true,
          writerGeneration: true, termsVersion: true } });
      const unifiedInput = record(turn.input) && record(turn.input.unified) ? turn.input.unified : undefined;
      if (!run || run.ownerId !== turn.ownerId || run.conversationId !== turn.conversationId
        || !['MAIN', 'STUDY'].includes(run.purpose) || run.status !== 'RUNNING' || run.writerGeneration !== generation
        || run.termsVersion !== conversation.termsVersion || !isReadOnlyUnifiedCompanionTurn({ input: turn.input, conversation })
        || unifiedInput?.runId !== run.id || unifiedInput?.purpose !== run.purpose) return false;
      const steps = await tx.aiRunStepReservation.findMany({ where: { runId: run.id },
        select: { status: true, providerRequestId: true } });
      const reserved = steps.filter(step => step.status === 'RESERVED');
      if (reserved.length !== 1 || steps.some(step => ['UNKNOWN', 'SENT'].includes(step.status))
        || typeof reserved[0]?.providerRequestId !== 'string') return false;
      const providerRequest = await tx.aiProviderRequest.findUnique({ where: { callerService_requestId: {
        callerService: 'ai-service', requestId: reserved[0]!.providerRequestId,
      } }, select: { id: true } });
      if (providerRequest) return false;
      const requeuedRun = await tx.aiUnifiedRun.updateMany({ where: { id: run.id, ownerId: turn.ownerId,
        conversationId: turn.conversationId, status: 'RUNNING', revision: run.revision, workflowEpoch: run.workflowEpoch,
        writerGeneration: generation }, data: { status: 'QUEUED' } });
      if (!requeuedRun.count) throw operatorError('STALE_TASK');
      const released = await tx.learningCompanionTurn.updateMany({ where: { id: turn.id, writerGeneration: generation,
        leaseToken: lease.leaseToken, workerSlot: lease.workerSlot, status: 'RUNNING', backgroundRevision: job.targetRevision,
        payloadExpiresAt: { gt: now } }, data: {
        status: 'QUEUED', revision: { increment: 1 }, workerSlot: null, leaseToken: { increment: 1 },
        heartbeatAt: null, leaseUntil: null,
      } });
      if (!released.count) throw operatorError('STALE_TASK');
      await tx.aiAgentJobOutbox.update({ where: { id: outbox.id }, data: {
        // No provider request exists. Start the active timer on reclaim, still bounded by job and payload expiry.
        activeDeadlineAt: null, deliveryState: 'RETRY_WAIT', executionAttempts: { decrement: 1 }, nextAttemptAt: new Date(Date.now() + 30_000), boundLeaseToken: null,
        boundWriterGeneration: null, lastErrorCode: reason,
      } });
      return true;
    }, { timeout: 15_000 });
  }

  async startBackgroundExecution(lease: CompanionLease, job: AiBackgroundJob): Promise<{
    started: boolean; exhausted?: boolean; activeDeadlineAt?: Date;
  }> {
    if (job.kind !== 'RUN_COMPANION' || job.targetId !== lease.turnId) return { started: false };
    return this.prisma.$transaction(async tx => {
      await operatorAdmissionLock(tx);
      const generation = await this.activeGeneration(tx);
      const turn = await lockCompanionTurn(tx, lease.turnId);
      const now = new Date();
      if (generation !== lease.writerGeneration || turn.backgroundRevision !== job.targetRevision
        || turn.writerGeneration !== job.writerGeneration || turn.payloadExpiresAt <= now
        || Date.parse(job.expiresAt) <= now.getTime()) return { started: false };
      assertCompanionLease(turn, lease, now);
      const conversation = await tx.learningCompanionConversation.findUnique({ where: { id: turn.conversationId },
        select: { status: true, profileVersion: true, payloadExpiresAt: true } });
      if (!conversation || conversation.status !== 'ACTIVE' || conversation.profileVersion !== job.profileVersion
        || conversation.payloadExpiresAt <= now) return { started: false };
      const outbox = await lockBackgroundJob(tx, job);
      if (!outbox || outbox.deliveryState !== 'CLAIMED' || outbox.boundLeaseToken !== lease.leaseToken
        || outbox.boundWriterGeneration !== generation) return { started: false };
      if (outbox.executionAttempts >= 3) {
        const journal = record(turn.usageJournal) ? turn.usageJournal : undefined;
        const unifiedRun = typeof tx.aiUnifiedRun?.findUnique === 'function'
          ? await tx.aiUnifiedRun.findUnique({ where: { turnId: turn.id }, select: { id: true } })
          : null;
        const unifiedSteps = unifiedRun && typeof tx.aiRunStepReservation?.findMany === 'function'
          ? await tx.aiRunStepReservation.findMany({ where: { runId: unifiedRun.id }, select: { status: true } })
          : [];
        const unifiedUncertain = unifiedSteps.some(step => ['UNKNOWN', 'SENT', 'RESERVED'].includes(step.status));
        const unifiedHasSettled = unifiedSteps.some(step => step.status === 'SETTLED');
        const uncertain = turn.dispatchState !== 'NOT_SENT' || readCompanionRecoveryLocator(turn.usageJournal) !== undefined
          || journal !== undefined && Object.hasOwn(journal, 'recoveryLocator') || unifiedUncertain;
        const released = await tx.learningCompanionTurn.updateMany({ where: { id: turn.id, writerGeneration: generation,
          leaseToken: lease.leaseToken, workerSlot: lease.workerSlot, status: 'RUNNING' }, data: {
          status: uncertain ? 'UNKNOWN' : 'FAILED', reason: uncertain ? 'UNKNOWN_OUTCOME' : 'UNAVAILABLE',
          ...(uncertain
            ? { dispatchState: 'UNKNOWN', ...(journal ? { usageJournal: operatorJson({ ...journal, phase: 'UNKNOWN' }) } : {}) }
            : unifiedHasSettled ? { dispatchState: 'SENT' } : {}),
          revision: { increment: 1 }, workerSlot: null,
          leaseToken: { increment: 1 }, heartbeatAt: null, leaseUntil: null,
        } });
        if (!released.count) return { started: false };
        if (unifiedRun) {
          await this.closeUnifiedRunInTx(tx, turn.id, generation, uncertain ? 'UNKNOWN' : 'FAILED');
        }
        await tx.aiAgentJobOutbox.update({ where: { id: outbox.id }, data: {
          deliveryState: uncertain ? 'COMPLETE' : 'DEAD_LETTER', boundLeaseToken: null, boundWriterGeneration: null,
          lastErrorCode: uncertain ? 'UNKNOWN_OUTCOME' : 'EXECUTION_ATTEMPTS_EXHAUSTED',
        } });
        return { started: false, exhausted: true };
      }
      const activeDeadlineAt = outbox.activeDeadlineAt ?? new Date(Math.min(now.getTime() + this.config.turnTimeoutMs,
        turn.payloadExpiresAt.getTime(), conversation.payloadExpiresAt.getTime(), Date.parse(job.expiresAt)));
      await tx.aiAgentJobOutbox.update({ where: { id: outbox.id }, data: {
        executionAttempts: { increment: 1 }, ...(outbox.activeDeadlineAt ? {} : { activeDeadlineAt }),
      } });
      return { started: true, activeDeadlineAt };
    }, { timeout: 15_000 });
  }

  async tick() {
    if (this.ticking || this.stopping || !this.config.enabled || this.config.mode === 'OFF') return;
    this.ticking = true;
    const currentTick = this.runTick();
    this.currentTick = currentTick;
    try { await currentTick; } finally {
      this.ticking = false;
      if (this.currentTick === currentTick) this.currentTick = undefined;
    }
  }

  private async runTick() {
    const active = new Set<Promise<void>>();
    while (!this.stopping) {
      while (!this.stopping && active.size < Math.min(this.config.maxSlots, 2)) {
        const lease = await this.claim();
        if (!lease) break;
        const running = this.run(lease).then(() => undefined).finally(() => active.delete(running));
        active.add(running);
      }
      if (!active.size) break;
      await Promise.race(active);
    }
    await Promise.all(active);
  }

  private async run(lease: CompanionLease, parentSignal?: AbortSignal, activeDeadlineAt?: string,
    backgroundJob?: AiBackgroundJob): Promise<'DEFERRED' | void> {
    const controller = new AbortController();
    const abortFromParent = () => controller.abort(parentSignal?.reason ?? new Error('Aborted'));
    if (parentSignal?.aborted) abortFromParent();
    else parentSignal?.addEventListener('abort', abortFromParent, { once: true });
    this.aborts.set(lease.turnId, controller);
    const deadlineAt = activeDeadlineAt ?? new Date(Date.now() + this.config.turnTimeoutMs).toISOString();
    const heartbeat = setInterval(() => {
      void this.prisma.$transaction(async (tx) => {
        const turn = await lockCompanionTurn(tx, lease.turnId);
        assertCompanionLease(turn, lease);
        const now = new Date();
        await tx.learningCompanionTurn.update({ where: { id: turn.id }, data: {
          heartbeatAt: now, leaseUntil: new Date(now.getTime() + this.config.leaseMs),
        } });
      }).catch(() => controller.abort());
    }, 5000);
    heartbeat.unref();
    const deadline = setTimeout(() => controller.abort(new Error('TIMEOUT')),
      Math.max(1, Date.parse(deadlineAt) - Date.now()));
    let preloadedRow: Awaited<ReturnType<CompanionService['loadRunningTurn']>> | undefined;
    try {
      preloadedRow = await this.loadRunningTurn(lease);
      const correlationId = safeCompanionTraceId(record(preloadedRow?.input) ? preloadedRow.input.traceId : undefined, lease.turnId);
      console.info('[CompanionService] Turn dequeued', { code: 'TURN_DEQUEUED', turnId: lease.turnId,
        traceId: correlationId, workerSlot: lease.workerSlot });
      await this.processTurn(lease, controller.signal, deadlineAt, preloadedRow, backgroundJob);
    } catch (error) {
      const queuedTurn = preloadedRow ?? await this.prisma.learningCompanionTurn.findUnique({ where: { id: lease.turnId }, select: { input: true } }).catch(() => null);
      const correlationId = safeCompanionTraceId(record(queuedTurn?.input) ? queuedTurn.input.traceId : undefined, lease.turnId);
      console.warn('[CompanionService] Turn execution failed', {
        turnId: lease.turnId,
        traceId: correlationId,
        code: 'TURN_EXECUTION_FAILED',
        timedOut: controller.signal.aborted,
        errorName: error instanceof Error ? error.name : undefined,
        errorCode: (error as { code?: string; status?: number } | null | undefined)?.code,
        errorStatus: (error as { status?: number } | null | undefined)?.status,
        errorAt: error instanceof Error ? error.stack?.split('\n')[1]?.trim().slice(0, 160) : undefined,
        ...(error && typeof error === 'object' && 'issues' in error && Array.isArray((error as { issues?: unknown[] }).issues)
          ? { zodPaths: (error as { issues: Array<{ path?: unknown[]; code?: string }> }).issues.slice(0, 4).map(i => `${i.code}:${(i.path ?? []).join('.')}`) }
          : {}),
      });
      if (error instanceof AiCapabilityError && error.code === 'CAPACITY_WAIT' && backgroundJob
        && preloadedRow?.conversation.engineVersion === 'UNIFIED_V1'
        && await this.deferBackgroundClaim(lease, backgroundJob, 'CAPACITY_WAIT')) {
        console.info('[CompanionService] Turn deferred for capacity', { code: 'CAPACITY_WAIT', turnId: lease.turnId });
        return 'DEFERRED';
      }
      const failureCode = record(error) && typeof error.code === 'string' ? error.code : undefined;
      if (preloadedRow?.conversation.engineVersion === 'UNIFIED_V1') {
        console.warn('[CompanionService] Unified processing failed', {
          turnId: lease.turnId, stage: 'turn',
          reason: failureCode && ['EXPIRED','CONSENT_STALE','STALE_TASK','SOURCE_UNAVAILABLE','QUOTA_EXCEEDED',
            'INVALID_INPUT','P2024','P2028','P2034','ETIMEDOUT'].includes(failureCode) ? failureCode : 'UNAVAILABLE',
        });
      }
      if (backgroundJob && preloadedRow?.conversation.engineVersion === 'UNIFIED_V1' && this.unified?.ledger) {
        const terminal = await this.prisma.$transaction(async tx => {
          await tx.$queryRaw`SELECT id FROM ai_runtime_authorities WHERE id = 'ai' FOR UPDATE`;
          await operatorAdmissionLock(tx);
          const current = await lockCompanionTurn(tx, lease.turnId);
          const now = new Date();
          if (current.ownerId !== lease.ownerId || current.conversationId !== lease.conversationId
            || current.status !== 'RUNNING' || current.leaseToken !== lease.leaseToken || current.workerSlot !== lease.workerSlot
            || current.writerGeneration !== lease.writerGeneration || current.backgroundRevision !== backgroundJob.targetRevision
            || !current.leaseUntil || current.leaseUntil <= now) return undefined;
          const candidate = await tx.aiUnifiedRun.findUnique({ where: { turnId: lease.turnId }, select: { id: true } });
          if (!candidate) return undefined;
          return this.unified!.ledger.cancelQueuedRunIn(tx, { runId: candidate.id, turnId: lease.turnId,
            ownerId: lease.ownerId, conversationId: lease.conversationId,
            terminalStatus: failureCode === 'EXPIRED' ? 'EXPIRED' : 'FAILED',
            capacityWaitProof: { jobId: backgroundJob.jobId, targetRevision: backgroundJob.targetRevision,
              deliveryRevision: backgroundJob.deliveryRevision, leaseToken: lease.leaseToken,
              writerGeneration: lease.writerGeneration } });
        }, { timeout: 15_000 });
        if (terminal) {
          const status = terminal.dispatchState === 'UNKNOWN' ? 'UNKNOWN' : 'FAILED';
          const reason = status === 'UNKNOWN' ? 'UNKNOWN_OUTCOME'
            : failureCode && ['SOURCE_UNAVAILABLE','CONSENT_STALE','EXPIRED','STALE_TASK','INVALID_INPUT','QUOTA_EXCEEDED'].includes(failureCode)
              ? failureCode : 'UNAVAILABLE';
          await this.finish(lease, status, reason, terminal.dispatchState);
          return;
        }
      }
      const turn = await this.prisma.learningCompanionTurn.findUnique({ where: { id: lease.turnId } }).catch(() => null);
      if (preloadedRow?.conversation?.engineVersion === 'UNIFIED_V1' && typeof this.prisma.aiUnifiedRun?.findUnique === 'function') {
        let lookupFailed = false;
        let unifiedRun: { id: string; status: string } | null = null;
        let steps: Array<{ status: string }> = [];
        try {
          unifiedRun = await this.prisma.aiUnifiedRun.findUnique({ where: { turnId: lease.turnId }, select: { id: true, status: true } });
          steps = unifiedRun && typeof this.prisma.aiRunStepReservation?.findMany === 'function'
            ? await this.prisma.aiRunStepReservation.findMany({ where: { runId: unifiedRun.id }, select: { status: true } })
            : [];
        } catch {
          lookupFailed = true;
        }
        const uncertain = lookupFailed || steps.some(step => ['UNKNOWN', 'SENT', 'RESERVED'].includes(step.status));
        const hasSettled = !lookupFailed && steps.some(step => step.status === 'SETTLED');
        const terminalStatus = uncertain ? 'UNKNOWN' : 'FAILED';
        const dispatchState = uncertain ? 'UNKNOWN' : hasSettled ? 'SENT' : (turn?.dispatchState === 'NOT_SENT' ? 'NOT_SENT' : 'UNKNOWN');
        if (unifiedRun && ['QUEUED', 'RUNNING'].includes(unifiedRun.status)) {
          await this.prisma.aiUnifiedRun.updateMany({
            where: { id: unifiedRun.id, status: { in: ['QUEUED', 'RUNNING'] }, writerGeneration: lease.writerGeneration },
            data: { status: terminalStatus === 'UNKNOWN' || dispatchState === 'UNKNOWN' ? 'UNKNOWN' : 'FAILED' },
          });
        }
        if (dispatchState === 'NOT_SENT' && terminalStatus === 'FAILED') {
          await this.finish(lease, 'FAILED', 'UNAVAILABLE', 'NOT_SENT');
        } else if (terminalStatus === 'FAILED' && dispatchState === 'SENT') {
          await this.finish(lease, 'FAILED', 'UNAVAILABLE', 'SENT');
        } else {
          await this.finish(lease, 'UNKNOWN', 'UNKNOWN_OUTCOME', 'UNKNOWN');
        }
      } else if (turn?.dispatchState === 'NOT_SENT') {
        await this.finish(lease, 'FAILED', 'UNAVAILABLE', 'NOT_SENT');
      }
      else await this.finish(lease, 'UNKNOWN', 'UNKNOWN_OUTCOME', 'UNKNOWN');
    } finally {
      clearTimeout(deadline);
      clearInterval(heartbeat);
      parentSignal?.removeEventListener('abort', abortFromParent);
      this.aborts.delete(lease.turnId);
    }
  }

  private formulateLocalContextAnswer(contexts: ResolvedCompanionContext[], _query: string): CompanionDraftAnswer {
    if (contexts.some((ctx) => ctx.ref.kind === 'PUBLIC_ROADMAP' || ctx.ref.kind === 'SKILL_ROADMAP')) {
      return companionDraftAnswerSchema.parse({
        blocks: [{ text: 'NexEdu mới kiểm tra thông tin nguồn này; AI chưa được đọc nội dung. Bạn có thể mở nguồn, hoặc bỏ chọn nguồn rồi nhập một câu hỏi kiến thức chung mới.',
          evidence: 'GENERAL', citationRefs: [] }],
        groundingStatus: 'GENERAL',
      });
    }
    const lines: string[] = [];
    for (const ctx of contexts) {
      lines.push(`### Ngữ cảnh: ${ctx.title}`);
      lines.push(`- **Phạm vi**: ${ctx.scope}`);
      if (ctx.omittedFields && ctx.omittedFields.length > 0) {
        lines.push(`- **Bảo mật**: Các trường riêng tư (${ctx.omittedFields.join(', ')}) được giữ an toàn trong hệ thống.`);
      }
    }
    lines.push(`---\n*Ngữ cảnh học tập được xử lý an toàn trong nội bộ NexEdu (LOCAL_ONLY), không chia sẻ nội dung riêng tư sang mô hình AI bên ngoài.*`);
    const answerText = lines.join('\n\n');
    return companionDraftAnswerSchema.parse({
      blocks: [{
        text: truncateCompanionText(answerText, { maxCodePoints: COMPANION_BOUNDS.answerChars,
          maxBytes: COMPANION_BOUNDS.answerChars * 4, graphemeAware: true }),
        evidence: 'GENERAL',
        citationRefs: [],
      }],
      groundingStatus: 'GENERAL',
    });
  }

  private loadRunningTurn(lease: CompanionLease) {
    return this.prisma.learningCompanionTurn.findFirst({ where: { id: lease.turnId, ownerId: lease.ownerId, conversationId: lease.conversationId }, include: { conversation: true } });
  }

  private async processTurn(lease: CompanionLease, signal: AbortSignal,
    deadlineAt = new Date(Date.now() + this.config.turnTimeoutMs).toISOString(),
    preloadedRow?: Awaited<ReturnType<CompanionService['loadRunningTurn']>>, backgroundJob?: AiBackgroundJob) {
    await this.refreshRuntimeConfig({ userId: lease.ownerId, userRole: 'learner', traceId: '' });
    const row = preloadedRow !== undefined ? preloadedRow : await this.loadRunningTurn(lease);
    if (!row || row.status !== 'RUNNING' || row.conversation.status !== 'ACTIVE' || row.conversation.payloadExpiresAt <= new Date()) throw operatorError('STALE_TASK');
    if (row.dispatchState === 'NOT_SENT') {
      const consent = await this.readAccountConsent(lease.ownerId, row.conversation.termsVersion, row.conversation.profileVersion);
      if (!consent.accepted) {
        await this.finish(lease, 'FAILED', 'CONSENT_STALE', 'NOT_SENT');
        return;
      }
    }
    if (row.conversation.engineVersion === 'UNIFIED_V1') {
      if (!this.unified) throw operatorError('UNAVAILABLE', 503);
      this.optimizer.recordCacheBypass('companion-text');
      const stored = row.input as { unified?: { purpose?: string } } | null;
      const outcome = stored?.unified?.purpose === 'STUDY'
        ? await this.study?.runTurn(lease, row, signal, Date.parse(deadlineAt), backgroundJob)
        : await this.unified.runTurn(lease, row, signal, backgroundJob);
      if (!outcome) throw operatorError('UNAVAILABLE', 503);
      const contextSummary = 'contextSummary' in outcome && Array.isArray(outcome.contextSummary)
        ? outcome.contextSummary as NonNullable<CompanionTurnView['contextSummary']> : undefined;
      const clarification = 'clarification' in outcome ? companionClarificationViewSchema.safeParse(outcome.clarification) : undefined;
      await this.finish(lease, outcome.status, outcome.reason, outcome.dispatchState, outcome.answer, undefined, outcome.bundle,
        false, undefined, contextSummary,
        'answerPurpose' in outcome && outcome.answerPurpose === 'PERSONAL_ROADMAP_READ'
          ? 'PERSONAL_ROADMAP_READ' : undefined, undefined, undefined,
        'answerOrigin' in outcome && typeof outcome.answerOrigin === 'string' ? outcome.answerOrigin : undefined,
        undefined, undefined, 'memoryCandidates' in outcome && Array.isArray(outcome.memoryCandidates) ? outcome.memoryCandidates : undefined,
        clarification?.success ? clarification.data : undefined);
      return;
    }
    if (!this.config.enabled || this.config.mode === 'OFF' || row.conversation.profileVersion !== this.config.profileVersion || row.conversation.termsVersion !== this.config.termsVersion) {
      await this.finish(lease, 'FAILED', 'CONSENT_STALE', 'NOT_SENT');
      return;
    }
    const text = jsonText(row.input);
    if (!text) { await this.finish(lease, 'FAILED', 'INVALID_INPUT', 'NOT_SENT'); return; }
    await this.assertActive({ userId: lease.ownerId, userRole: 'learner', traceId: '' });

    const inputObj = record(row.input) ? row.input : undefined;
    const correlationId = safeCompanionTraceId(inputObj?.traceId, lease.turnId);
    const actor: TaskActor = { userId: lease.ownerId, userRole: 'learner', traceId: correlationId };
    console.info('[CompanionService] Turn started', { code: 'TURN_STARTED', turnId: lease.turnId,
      traceId: correlationId, workerSlot: lease.workerSlot });
    const contextRefs = Array.isArray(inputObj?.contextRefs) ? (inputObj.contextRefs as CompanionContextRef[]) : undefined;
    const contextSnapshot = Array.isArray(inputObj?.contextSnapshot) ? (inputObj.contextSnapshot as CompanionContextSnapshot[]) : undefined;
    const fallbackJournal = parseBudgetJournal(row.usageJournal);
    if (isCompanionFallbackJournalV3(fallbackJournal) && ['REFINE', 'SYNTHESIZE'].includes(fallbackJournal.activePhase)
      && fallbackJournal.inferenceFallback.state === 'RUNNING') {
      const activePhase = fallbackJournal.activePhase as 'REFINE' | 'SYNTHESIZE';
      lease.inferenceFallbackRootRequestId = fallbackJournal.inferenceFallback.backupRootRequestId;
      const checkpoint = storedReadCheckpoint(row.result);
      const sourceRequest = fallbackJournal.requests.find((request) => request.requestId === fallbackJournal.inferenceFallback.sourceRequestId);
      const activeBackup = fallbackJournal.backupRequests.find((request) => request.requestId === fallbackJournal.inferenceFallback.activeRequestId);
      const publicEvidence = checkpoint?.observations.length
        && checkpoint.observations.every((observation) => (observation.page.status === 'OK' || observation.page.status === 'NO_MATCH')
          && observation.page.provenance.owner === 'COURSE' && observation.page.provenance.exportDisposition === 'GENERAL');
      const recoveryActionCandidate = (isAppendRequestCandidate(text) || isCloneRequestCandidate(text) || isAmbiguousActionRequest(text)
        || isCreateRoadmapRequestCandidate(text)) && !isAssentQuery(text) && !isDissentQuery(text) && !isUnsupportedCandidate(text);
      const safeInput = inputObj?.mode !== 'PRACTICE' && inputObj?.kind !== 'ACTION_HANDOFF'
        && inputObj?.imageRefs === undefined && inputObj?.backupConsent !== undefined
        && !recoveryActionCandidate && !isReadMyRoadmapsRequest(text)
        && !contextRefs?.some((ref) => !['PUBLIC_ROADMAP', 'SKILL_ROADMAP', 'ITEM'].includes(ref.kind));
      if (!checkpoint || !sourceRequest || sourceRequest.requestId !== deriveCompanionReadRequestId(lease.ownerId, lease.turnId, sourceRequest.phase)
        || !this.backupReadSourceCanResume(sourceRequest)
        || !activeBackup || activeBackup.phase !== activePhase || activeBackup.dispatchCertainty !== 'NOT_SENT'
        || activeBackup.requestId !== deriveFallbackCapabilityRequestId('COMPANION', lease.turnId, activePhase, activePhase === 'REFINE' ? 2 : 3)
        || activeBackup.attemptIds.length !== 0 || activeBackup.reservedUsdMicros !== '0' || activeBackup.actualUsdMicros !== '0'
        || !publicEvidence || !safeInput || checkpoint.passages?.some((passage) => passage.access !== 'PUBLIC'
          || passage.providerUseEligible !== true)) {
        await this.finish(lease, 'UNKNOWN', 'UNKNOWN_OUTCOME', 'UNKNOWN');
        return;
      }
      const generation = companionGenerationInputSchema.parse({ approvedProfile: { id: 'companion.default', version: row.conversation.profileVersion },
        query: text, messages: [], passages: checkpoint.passages ?? [],
        retrievalReason: checkpoint.passages?.length ? 'MATCH' : 'NO_MATCH', ...(checkpoint.readView ? { readView: checkpoint.readView } : {}) });
      await this.executeReadTurn(lease, actor, text, row.conversation.profileVersion, row.revision, signal, {
        generation, observations: checkpoint.observations, searches: checkpoint.searches,
        ...(checkpoint.readView ? { readView: checkpoint.readView } : {}),
        ...(checkpoint.details ? { details: checkpoint.details } : {}),
        ...(checkpoint.requestedRefs ? { requestedRefs: checkpoint.requestedRefs } : {}),
        ...(checkpoint.contextRefs ? { contextRefs: checkpoint.contextRefs } : {}),
        ...(checkpoint.passages ? { passages: checkpoint.passages } : {}),
        ...(checkpoint.selectedRefs ? { selectedRefs: checkpoint.selectedRefs } : {}),
        ...(checkpoint.citations ? { citations: checkpoint.citations } : {}),
        ...(checkpoint.publicSnapshotFingerprint !== undefined ? { publicSnapshotFingerprint: checkpoint.publicSnapshotFingerprint } : {}),
        phase: activePhase, generationCount: fallbackJournal.requests.length + fallbackJournal.backupRequests.length - 2,
        // Recovered public evidence may have used two context reads per READ phase.
        readCount: checkpoint.observations.length + 4,
        revision: row.revision, publicOnly: true,
      }, deadlineAt);
      return;
    }
    const hasImages = Array.isArray(inputObj?.imageRefs) && inputObj.imageRefs.length > 0;
    const isActionCandidate = (isAppendRequestCandidate(text) || isCloneRequestCandidate(text) || isAmbiguousActionRequest(text))
      && !isAssentQuery(text) && !isDissentQuery(text) && !isUnsupportedCandidate(text);
    let eligibleContextPassages: CompanionKnowledgePassage[] = [];
    let contextCitations: CompanionContextCitation[] = [];
    let resolvedContexts: CompanionContextResolution | undefined;

    if (contextRefs && contextRefs.length > 0) {
      if (!this.contexts) {
        await this.finish(lease, 'FAILED', 'UNAVAILABLE', 'NOT_SENT');
        return;
      }
      let resolution: CompanionContextResolution;
      try {
        resolution = await this.contexts.resolveCompanionContexts(actor, contextRefs, signal);
      } catch (error) {
        if (signal.aborted) throw error;
        await this.finish(lease, 'FAILED', 'SOURCE_UNAVAILABLE', 'NOT_SENT');
        return;
      }
      if (resolution.rejected.length > 0 || resolution.contexts.length !== contextRefs.length) {
        await this.finish(lease, 'FAILED', 'SOURCE_UNAVAILABLE', 'NOT_SENT');
        return;
      }
      resolvedContexts = resolution;

      if (contextSnapshot) {
        const isStale = contextSnapshot.length !== resolution.contexts.length || resolution.contexts.some((ctx, idx) => {
          const snap = contextSnapshot[idx];
          return !snap || contextRefKey(snap.ref) !== contextRefKey(ctx.ref) || snap.contentHash !== ctx.freshness.contentHash
            || snap.roadmapRevision !== ctx.freshness.roadmapRevision;
        });
        if (isStale) {
          await this.finish(lease, 'FAILED', 'SOURCE_UNAVAILABLE', 'NOT_SENT');
          return;
        }
      }

      const privateContexts = resolution.contexts.filter((context) => context.ref.kind === 'MY_ROADMAP');
      if (privateContexts.length && !isActionCandidate) {
        const answer = this.formulateLocalContextAnswer(privateContexts, text);
        const emptyBundle: CompanionKnowledgeBundle = { query: text, passages: [], relatedResources: [], retrievalReason: 'NO_MATCH' };
        const contextSummary = resolution.contexts.map((context) => ({ ref: context.ref, title: context.title.slice(0, 200),
          providerDisposition: context.ref.kind === 'MY_ROADMAP' ? 'LOCAL_ONLY' as const : context.providerDisposition }));
        await this.finish(lease, 'COMPLETED', undefined, 'NOT_SENT', answer, undefined, emptyBundle, false, undefined, contextSummary);
        return;
      }

      const allLocalOnly = resolution.contexts.every((context) => context.providerDisposition === 'LOCAL_ONLY');
      if (allLocalOnly) {
        const answer = this.formulateLocalContextAnswer(resolution.contexts, text);
        const emptyBundle: CompanionKnowledgeBundle = {
          query: text,
          passages: [],
          relatedResources: [],
          retrievalReason: 'NO_MATCH',
        };
        const contextSummary = resolution.contexts.map((c) => ({
          ref: c.ref,
          title: c.title.slice(0, 200),
          providerDisposition: c.providerDisposition,
        }));
        await this.finish(lease, 'COMPLETED', undefined, 'NOT_SENT', answer, undefined, emptyBundle, false, undefined, contextSummary);
        return;
      }

      let catalogSnapshot: RoadmapCatalogSnapshot | undefined;
      if (resolution.contexts.some(({ ref }) => ['PUBLIC_ROADMAP', 'SKILL_ROADMAP', 'ITEM'].includes(ref.kind))) {
        try { catalogSnapshot = await this.catalog(signal); }
        catch {
          if (signal.aborted) throw signal.reason;
          await this.finish(lease, 'FAILED', 'SOURCE_UNAVAILABLE', 'NOT_SENT');
          return;
        }
      }
      const catalogItems = catalogSnapshot?.dataset.items ?? [];
      const catalogItemsById = new Map(catalogItems.map((item) => [item.id, item]));
      const publicItemIds = new Set((catalogSnapshot?.dataset.roadmaps ?? [])
        .filter((roadmap) => roadmap.status === 'PREVIEW' || roadmap.status === 'SUPPORTED')
        .flatMap((roadmap) => roadmap.placements.map((placement) => placement.itemId)));

      eligibleContextPassages = [];
      contextCitations = [];
      for (const c of resolution.contexts.filter((ctx) => ctx.providerDisposition === 'ELIGIBLE' && ctx.ref.kind !== 'MY_ROADMAP')) {
        const ref = c.ref;
        let passageText = `${c.title}. ${c.scope}`;
        let sourceSnapshot: unknown = { title: c.title, scope: c.scope, freshness: c.freshness };
        let citationSource: CompanionContextCitation['source'] | undefined;
        const selectedItemIds = new Set<string>();
        const selectedItems: Array<{ id: string; title: string; summary: string; outcomes?: string[] }> = [];

        if (ref.kind === 'PUBLIC_ROADMAP' || ref.kind === 'SKILL_ROADMAP') {
          const refId = 'id' in ref ? ref.id : undefined;
          const roadmap = refId ? catalogSnapshot?.dataset.roadmaps.find((r) => r.id === refId
            && (r.status === 'PREVIEW' || r.status === 'SUPPORTED')) : undefined;
          if (!roadmap) {
            await this.finish(lease, 'FAILED', 'SOURCE_UNAVAILABLE', 'NOT_SENT');
            return;
          }
          const sourceItems = roadmap.placements.map((placement) => catalogItemsById.get(placement.itemId) ?? null);
          sourceSnapshot = { roadmap, items: sourceItems };
          citationSource = { kind: ref.kind === 'PUBLIC_ROADMAP' ? 'ROADMAP' : 'SKILL', sourceId: roadmap.id,
            title: roadmap.title, href: `/roadmaps/${encodeURIComponent(roadmap.slug)}` };
          {
            const parts: string[] = [];
            parts.push(`Lộ trình: ${roadmap.title}.`);
            if (roadmap.description) parts.push(`Mô tả: ${roadmap.description}.`);
            if (roadmap.scope?.outcomes?.length) {
              parts.push(`Mục tiêu học tập: ${roadmap.scope.outcomes.map((o) => o.description).join('; ')}.`);
            }

            const itemsById = catalogItemsById;
            const orderedGroups = Array.isArray(roadmap.groups) ? [...roadmap.groups].sort((a, b) => a.order - b.order) : [];

            if (orderedGroups.length > 0 && Array.isArray(roadmap.placements)) {
              parts.push('Cấu trúc và thứ tự học các môn (nodes):');
              for (const group of orderedGroups) {
                const placements = roadmap.placements
                  .filter((p) => p.groupId === group.id)
                  .sort((a, b) => a.order - b.order);
                if (placements.length === 0) continue;
                const itemList = placements.map((p) => {
                  const item = itemsById.get(p.itemId);
                  if (!item) return '';
                  selectedItemIds.add(item.id);
                  selectedItems.push({ id: item.id, title: item.title, summary: item.summary,
                    outcomes: item.content.outcomes.map((outcome) => outcome.description) });
                  const title = item.title;
                  const summary = item?.summary ? ` (${item.summary})` : '';
                  return `${title}${summary}`;
                }).join(' -> ');
                parts.push(`- Giai đoạn "${group.title}": ${itemList}`);
              }
            }

            const prereqs = Array.isArray(roadmap.relations) ? roadmap.relations.filter((r) => r.type === 'PREREQUISITE') : [];
            if (prereqs.length > 0 && Array.isArray(roadmap.placements)) {
              parts.push('Quan hệ tiên quyết giữa các node:');
              const placementsById = new Map(roadmap.placements.map((p) => [p.id, p]));
              for (const rel of prereqs) {
                const fromP = placementsById.get(rel.fromPlacementId);
                const toP = placementsById.get(rel.toPlacementId);
                if (fromP && toP) {
                  const fromTitle = itemsById.get(fromP.itemId)?.title ?? fromP.itemId;
                  const toTitle = itemsById.get(toP.itemId)?.title ?? toP.itemId;
                  parts.push(`- ${fromTitle} là môn tiên quyết cần học trước ${toTitle}.`);
                }
              }
            }

            passageText = truncateCompanionText(parts.join('\n'),
              { maxCodePoints: COMPANION_BOUNDS.textChars, maxBytes: COMPANION_BOUNDS.requestBytes, graphemeAware: true });
            if (selectedItems.length !== roadmap.placements.length) {
              await this.finish(lease, 'FAILED', 'SOURCE_UNAVAILABLE', 'NOT_SENT');
              return;
            }
          }
        } else if (ref.kind === 'ITEM') {
          if (!publicItemIds.has(ref.id) || !catalogItemsById.has(ref.id)) {
            await this.finish(lease, 'FAILED', 'SOURCE_UNAVAILABLE', 'NOT_SENT');
            return;
          }
          selectedItemIds.add(ref.id);
          const item = catalogItemsById.get(ref.id)!;
          const slug = catalogSnapshot?.dataset.roadmaps.find((roadmap) => (roadmap.status === 'PREVIEW' || roadmap.status === 'SUPPORTED')
            && roadmap.placements.some((placement) => placement.itemId === ref.id))?.slug;
          if (!slug) {
            await this.finish(lease, 'FAILED', 'SOURCE_UNAVAILABLE', 'NOT_SENT');
            return;
          }
          sourceSnapshot = item;
          citationSource = { kind: 'ITEM', sourceId: item.id, title: item.title,
            href: `/roadmaps/${encodeURIComponent(slug)}/items/${encodeURIComponent(item.id)}` };
          selectedItems.push({ id: item.id, title: item.title, summary: item.summary,
            outcomes: item.content.outcomes.map((outcome) => outcome.description) });
        }

        if (ref.kind === 'LESSON') {
          citationSource = { kind: 'LESSON', sourceId: `lesson:${ref.courseId}:${ref.lessonId}`, title: c.title,
            href: `/learn/${encodeURIComponent(ref.courseId)}/lesson/${encodeURIComponent(ref.lessonId)}` };
        }
        if (!citationSource) {
          await this.finish(lease, 'FAILED', 'SOURCE_UNAVAILABLE', 'NOT_SENT');
          return;
        }
        const contextFingerprint = personalFingerprint({ ref, freshness: c.freshness,
          sourceSnapshotHash: personalFingerprint(sourceSnapshot) });
        contextCitations.push({ ref: c.ref, fingerprint: contextFingerprint, source: citationSource });
        eligibleContextPassages.push({
          refId: randomUUID(),
          target: { kind: 'CONTEXT' as const, ref, fingerprint: contextFingerprint },
          locator: `${ref.kind.toLowerCase()}.summary`,
          text: passageText,
          contentHash: personalFingerprint({ text: passageText }),
          retrievedAt: new Date().toISOString(),
          access: 'PUBLIC' as const,
          providerUseEligible: true as const,
        });

        const normalizedQuery = normalizeCompanionQuery(text);
        for (const item of selectedItems) {
          if (!selectedItemIds.has(item.id)) continue;
          const itemTitleNorm = normalizeCompanionQuery(item.title);
          if (itemTitleNorm.length >= 3 && normalizedQuery.includes(itemTitleNorm) && eligibleContextPassages.length < COMPANION_BOUNDS.passages) {
            const itemPassageText = truncateCompanionText(
              `Môn học trong lộ trình: ${item.title}. Tóm tắt nội dung: ${item.summary || ''}. ${item.outcomes?.length ? `Mục tiêu: ${item.outcomes.join('; ')}` : ''}`,
              { maxCodePoints: COMPANION_BOUNDS.textChars, maxBytes: COMPANION_BOUNDS.requestBytes, graphemeAware: true });
            eligibleContextPassages.push({
              refId: randomUUID(),
              target: { kind: 'CONTEXT' as const, ref, fingerprint: contextFingerprint },
              locator: 'item.summary',
              text: itemPassageText,
              contentHash: personalFingerprint({ text: itemPassageText }),
              retrievedAt: new Date().toISOString(),
              access: 'PUBLIC' as const,
              providerUseEligible: true as const,
            });
          }
        }
      }
    }

    const actionOptions: CompanionActionOptions | undefined = undefined;

    const previous = await this.prisma.learningCompanionTurn.findMany({ where: { conversationId: lease.conversationId, sequence: { lt: row.sequence },
      status: 'COMPLETED', result: { not: Prisma.DbNull }, input: { not: Prisma.DbNull }, payloadExpiresAt: { gt: new Date() } },
      orderBy: { sequence: 'desc' }, take: Math.ceil(COMPANION_BOUNDS.historyMessages / 2) + 1 });

    let activePendingIntent: CompanionPendingIntent | undefined;
    const isReadRequest = isReadMyRoadmapsRequest(text);
    for (const priorTurn of previous) {
      if (!record(priorTurn.result)) continue;
      const priorPending = (priorTurn.result as any).pendingIntent;
      const parsedPending = companionPendingIntentSchema.safeParse(priorPending);
      if (!matchesCurrentContextHistory(priorTurn, contextRefs, contextSnapshot)) {
        if (parsedPending.success && parsedPending.data.status !== 'TERMINAL_CANCELLED') {
          await this.terminalizePendingIntent(actor.userId, lease.conversationId, parsedPending.data.originatingTurnId, actor.traceId);
        }
        break;
      }
      if (parsedPending.success) {
        if (parsedPending.data.status === 'TERMINAL_CANCELLED') break;
        if (isDissentQuery(text) || isReadRequest
          || (parsedPending.data.status === 'READY_TO_PREVIEW' && !isAssentQuery(text))) {
          await this.terminalizePendingIntent(actor.userId, lease.conversationId, parsedPending.data.originatingTurnId, actor.traceId);
          break;
        }
        activePendingIntent = parsedPending.data;
        break;
      }
    }

    const intentOutcome = this.resolveCompanionIntent({
      text,
      actor,
      contextRefs,
      actionOptions,
      activePendingIntent,
      turnId: lease.turnId,
      activeContextTitle: resolvedContexts?.contexts.map((c) => c.title).join(', '),
    });

    if (intentOutcome) {
      await this.terminalizeCompositionsForTopicChange(actor, lease.conversationId, previous);
      const answer = companionDraftAnswerSchema.parse({
        groundingStatus: 'GENERAL',
        actionDecision: intentOutcome.decision,
        blocks: [{ text: intentOutcome.answerText, evidence: 'GENERAL', citationRefs: [] }],
      });
      const emptyBundle = companionKnowledgeBundleSchema.parse({ query: text, passages: [], relatedResources: [], retrievalReason: 'NO_MATCH' });
      await this.finish(lease, 'COMPLETED', undefined, 'NOT_SENT', answer, undefined, emptyBundle,
        false, undefined, undefined, intentOutcome.answerPurpose, intentOutcome.pendingIntent);
      return;
    }

    const historyTurnLimit = Math.ceil(COMPANION_BOUNDS.historyMessages / 2);
    const historyTruncated = previous.length > historyTurnLimit;
    const historyTurns = previous.slice(0, historyTurnLimit).reverse();
    const historyProjection = timeoutSignal(signal, Math.min(COMPANION_BOUNDS.retrievalTimeoutMs, this.config.retrievalTimeoutMs, this.config.turnTimeoutMs));
    const messages: Array<{ role: 'user' | 'assistant'; text: string }> = [];
    try {
      const projectedTurns = await Promise.all(historyTurns.map(async (turn) => {
        if (isResearchHandoffTurn(turn)) return undefined;
        // UC1/UC3 boundary (§7.3): strictly exclude new delegated RESEARCH_RESULT turns & derived payloads from provider history
        if (record(turn.input) && turn.input.kind === 'RESEARCH_RESULT') return undefined;
        if (record(turn.result) && record(turn.result.presentation) && turn.result.presentation.kind !== 'CHAT') return undefined;
        if (record(turn.result) && turn.result.lineage) return undefined;
        const privateContextHistory = record(turn.input) && Array.isArray(turn.input.contextRefs)
          && turn.input.contextRefs.some((ref) => record(ref) && ref.kind === 'MY_ROADMAP')
          || record(turn.result) && Array.isArray(turn.result.contextSummary) && turn.result.contextSummary.some((context) => record(context)
            && (context.providerDisposition === 'LOCAL_ONLY' || record(context.ref) && context.ref.kind === 'MY_ROADMAP'));
        if (privateContextHistory) return undefined;
        if (!matchesCurrentContextHistory(turn, contextRefs, contextSnapshot)) return undefined;
        if (record(turn.input) && (turn.input.kind === 'ACTION_HANDOFF' || turn.input.mode === 'PRACTICE' || turn.input.lineage || turn.input.imageRefs)) return undefined;
        const userText = jsonText(turn.input);
        const isCatalogLookup = record(turn.result) && turn.result.answerPurpose === 'CATALOG_LOOKUP';
        const historicalGeneralText = isCatalogLookup ? undefined : generalHistoryText(turn.result);
        const priorContextRefs = record(turn.input) && Array.isArray(turn.input.contextRefs) ? turn.input.contextRefs as CompanionContextRef[] : undefined;
        const priorContextSnapshots = record(turn.input) && Array.isArray(turn.input.contextSnapshot)
          ? turn.input.contextSnapshot as CompanionContextSnapshot[] : undefined;
        let assistantText = historicalGeneralText;
        if (!assistantText && !isCatalogLookup) {
          if (!isProviderMode(this.config.mode)) {
            assistantText = answerText(await this.projectStoredAnswer(turn.result, historyProjection.signal, actor, priorContextRefs,
              undefined, false, priorContextSnapshots));
          } else if (priorContextRefs?.length
            && (!priorContextSnapshots || priorContextSnapshots.length === priorContextRefs.length)
            && priorContextRefs.every(ref => ref.kind === 'PUBLIC_ROADMAP' || ref.kind === 'SKILL_ROADMAP' || ref.kind === 'ITEM')) {
            const projected = await this.projectStoredAnswer(turn.result, historyProjection.signal, actor, priorContextRefs,
              contextCitations, false, priorContextSnapshots);
            // Keep displayed ordinals intact only when every block still has authorized evidence.
            if (projected.blocks.length && projected.blocks.every(block => block.evidence === 'GROUNDED'
              && block.citationRefs.every(ref => projected.supportingSources.some(source => source.citationRefs.includes(ref))))) {
              assistantText = answerText(projected);
            }
          }
          const storedEnvelope = storedAnswerEnvelope(turn.result);
          if ((priorContextRefs?.length || (storedEnvelope && hasGroundedContent(storedEnvelope.answer))) && !assistantText) {
            return undefined;
          }
        }
        return { userText, assistantText };
      }));
      const retainedTurns = projectedTurns.filter((entry): entry is NonNullable<typeof entry> => Boolean(entry));
      for (const [idx, entry] of retainedTurns.entries()) {
        const assistantCap = idx === retainedTurns.length - 1 ? COMPANION_BOUNDS.textChars : 900;
        if (entry.userText) messages.push({ role: 'user', text: truncateCompanionText(maskOperatorGoal(entry.userText),
          { maxCodePoints: COMPANION_BOUNDS.textChars, maxBytes: COMPANION_BOUNDS.requestBytes, graphemeAware: true }) });
        if (entry.assistantText) messages.push({ role: 'assistant', text: truncateCompanionText(maskOperatorGoal(entry.assistantText),
          { maxCodePoints: assistantCap, maxBytes: COMPANION_BOUNDS.requestBytes, graphemeAware: true }) });
      }
    } finally { historyProjection.close(); }
    if (!contextRefs?.length && await this.continuePriorReadFollowup(lease, actor, text,
      row.conversation.profileVersion, row.revision, signal, deadlineAt, previous, messages)) return;
    await this.terminalizeCompositionsForTopicChange(actor, lease.conversationId, previous);
    const eligibleTopicChain: string[] = [];
    for (const turn of [...historyTurns].reverse()) {
      if (isResearchHandoffTurn(turn)) break;
      if (!isEligibleTopicHistoryTurn(turn)) break;
      const priorQuery = jsonText(turn.input);
      if (priorQuery) eligibleTopicChain.unshift(maskOperatorGoal(priorQuery));
    }
    const relatedQuery = isAmbiguousFollowUp(text) && eligibleTopicChain.length
      ? Array.from(`${eligibleTopicChain.join(' ')} ${maskOperatorGoal(text)}`).slice(-COMPANION_BOUNDS.textChars).join('') : undefined;
    const legacyOwnedReadCandidate = !contextRefs?.length && !hasImages && inputObj?.mode !== 'PRACTICE'
      && isReadMyRoadmapsRequest(text);
    const catalogLookup = !contextRefs?.length && !hasImages && inputObj?.mode !== 'PRACTICE'
      && isCatalogDiscoveryQuery(text) && !isUnsupportedCandidate(text);
    const publicCatalogRead = !contextRefs?.length && !hasImages && inputObj?.mode !== 'PRACTICE'
      && !legacyOwnedReadCandidate
      && isPublicCatalogReadQuery(text) && !isUnsupportedCandidate(text);
    const publicReadSeed = (): CompanionReadSeed => ({
      generation: companionGenerationInputSchema.parse({
        approvedProfile: { id: 'companion.default', version: row.conversation.profileVersion },
        query: text,
        messages,
        passages: [],
        retrievalReason: 'NO_MATCH',
      }),
      observations: [],
      searches: [],
      publicOnly: true,
      phase: 'DECIDE',
      generationCount: 0,
      readCount: 0,
      revision: row.revision,
    });
    if ((isCatalogResearchQuery(text) || (publicCatalogRead && !catalogLookup))
      && !contextRefs?.length && !hasImages && inputObj?.mode !== 'PRACTICE'
      && !legacyOwnedReadCandidate && !isUnsupportedCandidate(text)
      && this.provider.generateReadDecision) {
      await this.executeReadTurn(lease, actor, text, row.conversation.profileVersion, row.revision, signal,
        publicReadSeed(), deadlineAt);
      return;
    }

    let bundle: CompanionKnowledgeBundle;
    if (eligibleContextPassages.length > 0) {
      bundle = companionKnowledgeBundleSchema.parse({ query: text, passages: eligibleContextPassages.slice(0, COMPANION_BOUNDS.passages),
        relatedResources: [], retrievalReason: 'MATCH' });
    } else {
      const retrievalBudget = timeoutSignal(signal, Math.min(this.config.retrievalTimeoutMs, this.config.turnTimeoutMs));
      try {
        bundle = companionKnowledgeBundleSchema.parse(await this.grounding.retrieveCompanionKnowledge(text, retrievalBudget.signal,
          relatedQuery ? { relatedQuery: truncateCompanionText(maskOperatorGoal(relatedQuery),
            { maxCodePoints: COMPANION_BOUNDS.textChars, maxBytes: COMPANION_BOUNDS.requestBytes, graphemeAware: true }) } : undefined));
      } catch (error) {
        if (signal.aborted) throw error;
        bundle = companionKnowledgeBundleSchema.parse({ query: text, passages: [], relatedResources: [], retrievalReason: 'SOURCE_UNAVAILABLE' });
      } finally {
        retrievalBudget.close();
      }
      if (catalogLookup && this.provider.generateReadDecision
        && (bundle.retrievalReason === 'MATCH' || bundle.relatedResources.length > 0 || (bundle.relatedLearning?.length ?? 0) > 0)) {
        await this.executeReadTurn(lease, actor, text, row.conversation.profileVersion, row.revision, signal,
          publicReadSeed(), deadlineAt);
        return;
      }
      if (isProviderMode(this.config.mode) && !catalogLookup) {
        bundle = companionKnowledgeBundleSchema.parse({
          ...bundle,
          passages: [],
          retrievalReason: bundle.retrievalReason === 'SOURCE_UNAVAILABLE' ? 'SOURCE_UNAVAILABLE' : 'NO_MATCH',
        });
      }
    }
    const explicitResearchFollowup = !hasImages && inputObj?.mode !== 'PRACTICE' && !catalogLookup
      && isExplicitResearchFollowup(text);
    const resolvedResearch = !hasImages && inputObj?.mode !== 'PRACTICE' && !catalogLookup
      ? await this.resolvePriorJoinedResearch(actor, lease.conversationId, previous, explicitResearchFollowup, signal)
      : { contextItems: [], unavailableIgnored: [] };
    if (signal.aborted) throw signal.reason ?? operatorError('STALE_TASK');
    const boundedMessages = messages.slice(-COMPANION_BOUNDS.historyMessages);
    const delegationFeatureEnabled = Boolean(
      this.researchDelegations &&
      isMultiAgentV1Enabled() &&
      isResearchQualityEnabled() &&
      !hasImages &&
      inputObj?.mode !== 'PRACTICE' &&
      !catalogLookup,
    );
    let delegationEligible = false;
    if (delegationFeatureEnabled && this.researchTasks) {
      try { delegationEligible = (await this.researchTasks.getCapabilities(actor.userId)).primary.available; }
      catch { delegationEligible = false; }
    }
    const observedResearchCandidates: ObservedResearchContextCandidate[] = (resolvedContexts?.contexts ?? []).map((ctx, idx) => {
      const refId = ctx.ref.kind === 'LESSON'
        ? `ctx-lesson-${idx + 1}`
        : `ctx-${ctx.ref.kind.toLowerCase()}-${ctx.ref.id}`;
      const isPrivateOrLocal = ctx.ref.kind === 'LESSON' || ctx.providerDisposition === 'LOCAL_ONLY';
      return {
        id: refId.slice(0, 120),
        type: ctx.ref.kind,
        title: ctx.title,
        revisionOrFingerprint: ctx.freshness.roadmapRevision ?? ctx.freshness.contentHash,
        fetchedAt: new Date().toISOString(),
        rightsRef: ctx.ref.kind === 'MY_ROADMAP' ? 'owner-scoped-v1' : 'nexedu-public-v1',
        exportClass: isPrivateOrLocal
          ? 'LOCAL_ONLY'
          : ctx.ref.kind === 'MY_ROADMAP'
            ? 'OWNER_SCOPED_EXPORTABLE'
            : 'PUBLIC_CATALOG',
        sourceLocator: ctx.sourceSummary[0]?.locator ?? `${ctx.ref.kind}:${'id' in ctx.ref ? ctx.ref.id : ctx.ref.lessonId}`,
        excerpt: ctx.scope,
        actorAuthorized: ctx.readable,
      };
    });
    const exportableObservedRefs = observedResearchCandidates
      .filter((c): c is ObservedResearchContextCandidate & { type: 'PUBLIC_ROADMAP' | 'SKILL_ROADMAP' | 'ITEM' | 'MY_ROADMAP' | 'USER_CLARIFICATION' } =>
        c.type !== 'LESSON' && c.type !== 'PRIVATE_NOTE' && c.exportClass !== 'LOCAL_ONLY' && c.exportClass !== 'RESTRICTED')
      .map((c) => ({ id: c.id, type: c.type, title: c.title }));
    const input = companionGenerationInputSchema.parse({
      approvedProfile: { id: 'companion.default', version: row.conversation.profileVersion }, query: text,
      messages: boundedMessages, passages: bundle.passages, retrievalReason: bundle.retrievalReason,
      ...(actionOptions ? { actionOptions } : {}),
      ...(resolvedResearch.contextItems.length > 0 ? { researchContext: resolvedResearch.contextItems } : {}),
      ...(delegationFeatureEnabled && !delegationEligible ? { researchAdvisorUnavailable: true as const } : {}),
      ...(delegationEligible ? {
        delegationOptions: {
          enabled: true as const,
          availableCapabilities: ['research.advisor' as const],
          ...(exportableObservedRefs.length > 0 ? { observedContextRefs: exportableObservedRefs } : {}),
        },
      } : {}),
    });

    if (record(row.input) && row.input.mode === 'PRACTICE') {
      if (this.config.mode !== 'SCRIPTED' || !this.provider.generateCompanionPractice) {
        await this.finish(lease, 'FAILED', 'PROVIDER_POLICY_REQUIRED', 'NOT_SENT'); return;
      }
      const settings = z.object({count: z.number().int().min(1).max(5), format: z.enum(['MCQ', 'SHORT_ANSWER'])}).strict().parse(row.input.practice);
      await this.prepareDispatch(lease);
      const generated = await this.provider.generateCompanionPractice({...input, passages: [], retrievalReason: 'NO_MATCH', practice: settings}, signal);
      const practice = parseStoredCompanionPractice(generated.practice);
      await this.finish(lease, 'COMPLETED', undefined, 'NOT_SENT', undefined, generated.usage, undefined, generated.truncated, practice);
      return;
    }

    const imageRefs = Array.isArray(inputObj?.imageRefs) ? inputObj.imageRefs : undefined;
    let imagePart: { mimeType: string; dataBase64: string } | undefined;
    if (imageRefs && imageRefs.length > 0) {
      const imagesEnabled = Boolean(this.config.enabled && this.config.imagePolicy?.enabled
        && record(inputObj?.imageConsent)
        && inputObj.imageConsent.accepted === true
        && inputObj.imageConsent.termsVersion === this.config.imagePolicy.termsVersion
        && inputObj.imageConsent.profileVersion === this.config.imagePolicy.profileVersion);
      if (!imagesEnabled) {
        await this.finish(lease, 'FAILED', 'PROVIDER_POLICY_REQUIRED', 'NOT_SENT');
        return;
      }
      try {
        const ref = record(imageRefs[0]) ? imageRefs[0] : undefined;
        if (!ref || typeof ref.attachmentId !== 'string' || !UUID_PATTERN.test(ref.attachmentId)) throw operatorError('INVALID_INPUT', 400);
        const binding = record(inputObj?.imageBinding) ? inputObj.imageBinding : undefined;
        if (!binding || binding.attachmentId !== ref.attachmentId || typeof binding.sha256 !== 'string'
          || !/^[a-f0-9]{64}$/u.test(binding.sha256) || binding.termsVersion !== this.config.imagePolicy!.termsVersion
          || binding.profileVersion !== this.config.imagePolicy!.profileVersion) throw operatorError('SOURCE_UNAVAILABLE', 503);
        const view = await this.attachments.get(lease.ownerId, lease.conversationId, ref.attachmentId, lease.turnId);
        if (view.status !== 'READY' || !view.sha256 || view.sha256 !== binding.sha256 || view.mimeType !== binding.mimeType
          || view.size !== binding.size || view.expiresAt !== binding.expiresAt || view.expiresAt <= new Date().toISOString()) {
          throw operatorError('SOURCE_UNAVAILABLE', 503);
        }
        const content = await this.attachments.content(lease.ownerId, lease.conversationId, ref.attachmentId, 'INFER', lease.turnId);
        if (content.sha256 !== binding.sha256 || content.mimeType !== binding.mimeType
          || content.bytes.length !== binding.size || content.bytes.length > 5 * 1024 * 1024) {
          throw operatorError('SOURCE_UNAVAILABLE', 503);
        }
        imagePart = { mimeType: view.mimeType, dataBase64: content.bytes.toString('base64') };
      } catch (error) {
        if (signal.aborted) throw error;
        const code = record(error) && typeof error.code === 'string' ? error.code : 'SOURCE_UNAVAILABLE';
        await this.finish(lease, 'FAILED', code === 'EXPIRED' ? 'ATTACHMENT_UNAVAILABLE' : 'SOURCE_UNAVAILABLE', 'NOT_SENT');
        return;
      }
    }

    if (catalogLookup && bundle.retrievalReason === 'NO_MATCH') {
      const answer = companionDraftAnswerSchema.parse({ groundingStatus: 'GENERAL', blocks: [{
        text: 'Chưa tìm thấy Skill hoặc lộ trình công khai phù hợp trong Catalog NexEdu. Bạn có thể thử từ khóa khác hoặc hỏi một câu hỏi kiến thức cụ thể.',
        evidence: 'GENERAL', citationRefs: [],
      }] });
      await this.finish(lease, 'COMPLETED', undefined, 'NOT_SENT', answer, undefined, bundle, historyTruncated,
        undefined, undefined, 'CATALOG_LOOKUP');
      return;
    }
    if (catalogLookup && bundle.retrievalReason === 'SOURCE_UNAVAILABLE') {
      await this.finish(lease, 'FAILED', 'SOURCE_UNAVAILABLE', 'NOT_SENT');
      return;
    }
    const cacheQueryEligible = !delegationFeatureEnabled && this.optimizer.isEligibleForSharedCache({
      capability: 'companion-text',
      dataPolicy: resolvedContexts?.contexts.some((c) => c.ref.kind === 'MY_ROADMAP' || c.providerDisposition === 'LOCAL_ONLY')
        ? 'OWNER_SCOPED_READ'
        : 'GENERAL',
      query: text,
      historyLength: boundedMessages.length,
      passagesCount: bundle.passages.length,
      hasContextRefs: Boolean(contextRefs?.length),
      hasResearchContext: resolvedResearch.contextItems.length > 0,
      hasImages,
      mode: typeof inputObj?.mode === 'string' ? inputObj.mode : undefined,
      isActionCandidate,
      isCatalogLookup: catalogLookup || publicCatalogRead || legacyOwnedReadCandidate,
    }) && bundle.retrievalReason !== 'SOURCE_UNAVAILABLE' && this.config.mode !== 'SCRIPTED';
    if (!cacheQueryEligible) this.optimizer.recordCacheBypass('companion-text');
    if (cacheQueryEligible) {
      const cachedAnswer = await this.optimizer.getCachedCompanionAnswer({
        capability: 'companion-text',
        query: text,
        profileVersion: row.conversation.profileVersion,
        contentVersion: 'catalog-general-v1',
      });
      if (cachedAnswer) {
        await this.finish(lease, 'COMPLETED', undefined, 'NOT_SENT', cachedAnswer, undefined, bundle, historyTruncated);
        return;
      }
    }
    if (Date.parse(deadlineAt) - Date.now() <= COMPANION_PROVIDER_RESERVE_MS) {
      await this.finish(lease, 'FAILED', 'PROVIDER_TIMEOUT', 'NOT_SENT');
      return;
    }
    const dispatchJournal = await this.prepareDispatch(lease, legacyOwnedReadCandidate ? {
      phase: 'DECIDE', requestId: deriveCompanionCapabilityRequestId(lease.ownerId, lease.turnId), inputHash: serviceBodyHash(input),
    } : undefined);
    if (!dispatchJournal) return;
    if (isCompanionFallbackJournalV3(dispatchJournal)) {
      lease.inferenceFallbackRootRequestId = dispatchJournal.inferenceFallback.backupRootRequestId;
      if (dispatchJournal.inferenceFallback.state !== 'RUNNING') {
        await this.finish(lease, 'UNKNOWN', 'UNKNOWN_OUTCOME', 'UNKNOWN');
        return;
      }
    }
    if (imagePart && imageRefs?.length) {
      const binding = record(inputObj?.imageBinding) ? inputObj.imageBinding : undefined;
      const consent = record(inputObj?.imageConsent) ? inputObj.imageConsent : undefined;
      const policy = this.config.imagePolicy;
      if (!this.config.enabled || !policy?.enabled || !binding || !consent || consent.accepted !== true
        || consent.termsVersion !== policy.termsVersion || consent.profileVersion !== policy.profileVersion
        || binding.termsVersion !== policy.termsVersion || binding.profileVersion !== policy.profileVersion) {
        await this.finish(lease, 'FAILED', 'PROVIDER_POLICY_REQUIRED', 'NOT_SENT');
        return;
      }
      try {
        const ref = record(imageRefs[0]) ? imageRefs[0] : undefined;
        if (!ref || typeof ref.attachmentId !== 'string') throw operatorError('SOURCE_UNAVAILABLE', 503);
        const view = await this.attachments.get(lease.ownerId, lease.conversationId, ref.attachmentId, lease.turnId);
        if (view.status !== 'READY' || view.sha256 !== binding.sha256 || view.mimeType !== binding.mimeType
          || view.size !== binding.size || view.expiresAt !== binding.expiresAt || view.expiresAt <= new Date().toISOString()) {
          throw operatorError('SOURCE_UNAVAILABLE', 503);
        }
        const content = await this.attachments.content(lease.ownerId, lease.conversationId, ref.attachmentId, 'INFER', lease.turnId);
        if (content.sha256 !== binding.sha256 || content.mimeType !== binding.mimeType
          || content.bytes.length !== binding.size || content.bytes.length > 5 * 1024 * 1024) {
          throw operatorError('SOURCE_UNAVAILABLE', 503);
        }
        imagePart = { mimeType: view.mimeType, dataBase64: content.bytes.toString('base64') };
      } catch (error) {
        if (signal.aborted) throw error;
        await this.finish(lease, 'FAILED', 'SOURCE_UNAVAILABLE', 'NOT_SENT');
        return;
      }
    }
    if (resolvedContexts && contextRefs?.length && bundle.passages.length > 0) {
      try {
        contextCitations = await this.currentContextCitations(actor, contextRefs, bundle, signal, resolvedContexts);
      } catch {
        if (signal.aborted) throw signal.reason;
        await this.finish(lease, 'FAILED', 'SOURCE_UNAVAILABLE', 'NOT_SENT');
        return;
      }
    }
    let generated: CompanionGenerationResult;
    let rawGenerated: unknown;
    const phaseFallbackJournal = isCompanionFallbackJournalV3(dispatchJournal) ? dispatchJournal : undefined;
    const resumingAdvanced = isCompanionBudgetJournalV2(dispatchJournal) && dispatchJournal.activePhase === 'INITIAL_ADVANCED'
      || phaseFallbackJournal?.activePhase === 'INITIAL_ADVANCED';
    let initialGenerations = resumingAdvanced ? 2 : 1;
    const restartSafe = !imagePart && !hasImages && !isActionCandidate
      && (!resolvedContexts || resolvedContexts.contexts.every((context) => context.ref.kind !== 'MY_ROADMAP'
        && context.ref.kind !== 'LESSON'
        && context.providerDisposition === 'ELIGIBLE'));
    const backupGrant = record(inputObj?.backupConsent) && inputObj.backupConsent.accepted === true;
    const primaryWithBackup = !phaseFallbackJournal
      && process.env.NEXEDU_INFERENCE_FALLBACK_ENABLED === 'true'
      && Boolean(this.provider.getBackupConsentProfile && this.provider.getUsageProjection && this.provider.lookupBackupRequest)
      && backupGrant
      && restartSafe;
    const totalRemainingMs = Date.parse(deadlineAt) - Date.now() - COMPANION_PROVIDER_RESERVE_MS;
    if (totalRemainingMs <= 0) {
      if (isCompanionBudgetJournalV2(dispatchJournal)) await this.settleReadPhase(lease, dispatchJournal.activePhase, 'NOT_SENT');
      await this.finish(lease, 'FAILED', 'PROVIDER_TIMEOUT', 'NOT_SENT');
      return;
    }
    const providerBudgetMs = primaryWithBackup ? Math.max(1, Math.floor(totalRemainingMs / 2)) : totalRemainingMs;
    const primaryDeadlineAt = primaryWithBackup ? new Date(Date.now() + providerBudgetMs).toISOString() : deadlineAt;
    try {
      const providerSignal = timeoutSignal(signal, providerBudgetMs);
      try {
        if (phaseFallbackJournal) rawGenerated = await this.dispatchClaimedBackup(lease, phaseFallbackJournal, input,
          providerSignal.signal, row.revision, actor.traceId, deadlineAt);
        else rawGenerated = await this.provider.generateCompanionAnswer(input, providerSignal.signal, imagePart, {
          actorId: lease.ownerId, conversationId: lease.conversationId, turnId: lease.turnId,
          requestId: dispatchJournal.requestId, turnRevision: row.revision,
          traceId: actor.traceId, deadlineAt: primaryDeadlineAt,
          ...(resumingAdvanced ? { phase: 'INITIAL_ADVANCED' as const } : {}),
        });
      }
      finally { providerSignal.close(); }
    } catch (error) {
      const failure = providerFailure(error);
      if (!phaseFallbackJournal) {
        const claim = await this.claimInferenceFallback(lease, dispatchJournal.requestId, input,
          resumingAdvanced ? 'INITIAL_ADVANCED' : 'INITIAL', failure.usage, deadlineAt, restartSafe).catch(() => undefined);
        if (claim) {
          await this.processTurn(lease, signal, deadlineAt);
          return;
        }
        if (failure.definitelyNotSent) await this.finish(lease, 'FAILED', safeProviderFailureReason(error), 'NOT_SENT', undefined, failure.usage);
        else if (failure.usage || failure.definitivelySent) await this.finish(lease, 'FAILED', record(error) && error.code === 'PROVIDER_RESPONSE_INVALID' ? 'PROVIDER_RESPONSE_INVALID' : safeProviderFailureReason(error), 'SENT', undefined, failure.usage);
        else await this.finish(lease, 'UNKNOWN', record(error) && error.code === 'PROVIDER_TIMEOUT'
          ? 'PROVIDER_TIMEOUT_UNKNOWN' : 'UNKNOWN_OUTCOME', 'UNKNOWN', undefined, failure.usage);
        return;
      } else {
        if (failure.definitelyNotSent) await this.finish(lease, 'FAILED', safeProviderFailureReason(error), 'NOT_SENT', undefined, failure.usage);
        else if (failure.usage || failure.definitivelySent) await this.finish(lease, 'FAILED', record(error) && error.code === 'PROVIDER_RESPONSE_INVALID' ? 'PROVIDER_RESPONSE_INVALID' : safeProviderFailureReason(error), 'SENT', undefined, failure.usage);
        else await this.finish(lease, 'UNKNOWN', 'UNKNOWN_OUTCOME', 'UNKNOWN', undefined, failure.usage);
        return;
      }
    }

    const advancedRequest = companionAdvancedRequestSchema.safeParse(rawGenerated);
    if (advancedRequest.success) {
      const control = advancedRequest.data;
      if (isProviderMode(this.config.mode) && phaseFallbackJournal) {
        await this.finish(lease, 'FAILED', 'PROVIDER_RESPONSE_INVALID', control.dispatch.state, undefined, control.usage);
        return;
      }
      if (isProviderMode(this.config.mode) && !resumingAdvanced && !phaseFallbackJournal) {
        await this.finish(lease, 'FAILED', 'PROVIDER_RESPONSE_INVALID', control.dispatch.state, undefined, control.usage);
        return;
      }
      if (resumingAdvanced) {
        await this.settleReadPhase(lease, 'INITIAL_ADVANCED', control.dispatch.state, control.usage);
        await this.finish(lease, 'FAILED', 'PROVIDER_RESPONSE_INVALID', control.dispatch.state, undefined, control.usage);
        return;
      }
      if (control.dispatch.state !== 'SENT' || imagePart) {
        await this.finish(lease, 'UNKNOWN', 'UNKNOWN_OUTCOME', 'UNKNOWN', undefined, control.usage);
        return;
      }
      await this.adoptLegacyReadPhase(lease, dispatchJournal.requestId, serviceBodyHash(input), 'SENT', control.usage);
      const advancedId = deriveCompanionReadRequestId(lease.ownerId, lease.turnId, 'INITIAL_ADVANCED');
      if (await this.reserveCompositionGenerationForTurn(lease, { turnId: lease.turnId, requestId: advancedId, phase: 'INITIAL_ADVANCED' }) === null) {
        await this.finish(lease, 'FAILED', 'QUOTA_EXCEEDED', 'NOT_SENT');
        return;
      }
      const advancedJournal = await this.prepareDispatch(lease, { phase: 'INITIAL_ADVANCED', requestId: advancedId,
        inputHash: serviceBodyHash({ input, initialRequestId: dispatchJournal.requestId,
          decision: { kind: control.kind, reason: control.reason } }) });
      if (!advancedJournal) return;
      initialGenerations = 2;
      const remaining = Date.parse(deadlineAt) - Date.now() - COMPANION_PROVIDER_RESERVE_MS;
      if (remaining <= 0) {
        await this.settleReadPhase(lease, 'INITIAL_ADVANCED', 'NOT_SENT');
        await this.finish(lease, 'FAILED', 'PROVIDER_TIMEOUT', 'NOT_SENT');
        return;
      }
      const advancedSignal = timeoutSignal(signal, remaining);
      try {
        rawGenerated = await this.provider.generateCompanionAnswer(input, advancedSignal.signal, undefined, {
          actorId: lease.ownerId, conversationId: lease.conversationId, turnId: lease.turnId,
          requestId: advancedId, turnRevision: row.revision, phase: 'INITIAL_ADVANCED', traceId: actor.traceId, deadlineAt,
        });
      } catch (error) {
        const failure = providerFailure(error);
        const state = failure.definitelyNotSent ? 'NOT_SENT' : (failure.usage || failure.definitivelySent) ? 'SENT' : 'UNKNOWN';
        await this.settleReadPhase(lease, 'INITIAL_ADVANCED', state, failure.usage);
        await this.finish(lease, state === 'UNKNOWN' ? 'UNKNOWN' : 'FAILED',
          state === 'UNKNOWN' ? 'UNKNOWN_OUTCOME' : safeProviderFailureReason(error), state, undefined, failure.usage);
        return;
      } finally { advancedSignal.close(); }
    }

    const parsedGenerated = companionGenerationResultSchema.safeParse(rawGenerated);
    if (!parsedGenerated.success) {
      const usage = record(rawGenerated) ? providerUsage(rawGenerated.usage) : undefined;
      if (record(rawGenerated) && record(rawGenerated.dispatch) && rawGenerated.dispatch.state === 'UNKNOWN') {
        await this.finish(lease, 'UNKNOWN', 'UNKNOWN_OUTCOME', 'UNKNOWN', undefined, usage);
      } else if (isProviderMode(this.config.mode) && (usage || (record(rawGenerated) && record(rawGenerated.dispatch) && rawGenerated.dispatch.state === 'SENT'))) {
        await this.finish(lease, 'FAILED', 'PROVIDER_RESPONSE_INVALID', 'SENT', undefined, usage);
      } else if (this.config.mode === 'SCRIPTED') {
        await this.finish(lease, 'FAILED', 'PROVIDER_RESPONSE_INVALID', 'NOT_SENT');
      } else {
        await this.finish(lease, 'UNKNOWN', 'UNKNOWN_OUTCOME', 'UNKNOWN');
      }
      return;
    }
    generated = parsedGenerated.data;
    if (initialGenerations === 2 && !phaseFallbackJournal) await this.settleReadPhase(lease, 'INITIAL_ADVANCED', generated.dispatch.state, generated.usage);

    if (generated.dispatch.state === 'NOT_SENT' && this.config.mode !== 'SCRIPTED') {
      await this.finish(lease, 'FAILED', 'UNAVAILABLE', 'NOT_SENT', undefined, generated.usage);
      return;
    }
    if (generated.dispatch.state === 'UNKNOWN') {
      await this.finish(lease, 'UNKNOWN', 'UNKNOWN_OUTCOME', 'UNKNOWN', undefined, generated.usage);
      return;
    }
    if (contextRefs?.length && bundle.passages.length > 0) {
      try { contextCitations = await this.currentContextCitations(actor, contextRefs, bundle, signal, resolvedContexts); }
      catch {
        if (signal.aborted) throw signal.reason;
        await this.finish(lease, 'FAILED', 'SOURCE_UNAVAILABLE', generated.dispatch.state, undefined, generated.usage);
        return;
      }
    }
    const initialReadDecision = companionReadDecisionV1Schema.safeParse(generated.actionDecision);
    const parsedActionDecision = companionActionDecisionSchema.safeParse(generated.actionDecision);
    const answerProviderMode = companionProviderMode(generated.dispatch.provider);
    if (parsedActionDecision.success && parsedActionDecision.data.kind === 'DELEGATE_RESEARCH'
      && delegationEligible && this.researchDelegations) {
      try {
        const researchCaps = await this.researchTasks!.getCapabilities(actor.userId);
        if (!researchCaps.primary.available) {
          const unavailableText = parsedActionDecision.data.language === 'en'
            ? 'Research Advisor is currently unavailable. You can still ask a brief technology question or try this research request again later.'
            : 'Research Advisor hiện chưa thể nhận nghiên cứu mới. Bạn có thể hỏi một câu hỏi công nghệ ngắn hoặc thử lại yêu cầu này sau.';
          const unavailableAnswer = companionDraftAnswerSchema.parse({
            groundingStatus: 'GENERAL', actionDecision: { kind: 'CHAT' },
            blocks: [{ text: unavailableText, evidence: 'GENERAL', citationRefs: [] }],
          });
          await this.finish(lease, 'COMPLETED', undefined, generated.dispatch.state, unavailableAnswer,
            generated.usage, bundle, historyTruncated, undefined, undefined, undefined, undefined, undefined, answerProviderMode);
          return;
        }
        const delegationOrigin: TrustedDelegationOrigin = {
          ownerId: lease.ownerId,
          conversationId: lease.conversationId,
          originTurnId: lease.turnId,
          originRequestId: row.requestId,
          originRevision: row.revision,
          decisionOrdinal: 0,
          traceId: actor.traceId,
        };
        const demo = isResearchQualityEnabled();
        const decision = demo ? { ...parsedActionDecision.data, focusQuestions: parsedActionDecision.data.focusQuestions.slice(0, 2) }
          : parsedActionDecision.data;
        const seedUrls = demo ? [...new Set((text.match(/https:\/\/[^\s<>"')\]]+/gu) ?? []).slice(0, 5)
          .flatMap(url => matchApprovedPublisherUrl(url, APPROVED_PUBLISHER_SCOPE_V2)?.normalizedUrl ?? []))] : [];
        const contextPacket = buildResearchContext(delegationOrigin, decision, {
          observedCandidates: observedResearchCandidates,
          seedUrls,
          exportBinding: {
            purpose: 'research-text',
            profileVersion: researchCaps.primary.profileVersion,
            termsVersion: researchCaps.primary.termsVersion,
            sourcePolicyVersion: demo ? PUBLISHER_INDEX_POLICY_VERSION_V2 : PUBLISHER_INDEX_POLICY_VERSION,
            allowedSourceKinds: ['EXTERNAL', 'NEXEDU_PUBLIC'],
          },
          historyOmitted: boundedMessages.length > 0,
        });
        const delegationAnswer = companionDraftAnswerSchema.parse({
          ...(demo ? {
            groundingStatus: 'GENERAL',
            blocks: [{ text: decision.language === 'vi'
              ? 'Bạn có thể xem phạm vi bên dưới và xác nhận để bắt đầu đối chiếu tài liệu.'
              : 'Review the scope below and confirm to start the research.', evidence: 'GENERAL', citationRefs: [] }],
          } : generated.answer),
          actionDecision: decision,
        });
        await this.finish(
          lease, 'COMPLETED', undefined, generated.dispatch.state, delegationAnswer, generated.usage, bundle,
          historyTruncated || generated.truncated === true, undefined, undefined, undefined, undefined, undefined,
          answerProviderMode, undefined,
          {
            origin: delegationOrigin,
            decision,
            packet: contextPacket,
            disclosure: researchCaps.primary.disclosure,
          },
        );
        return;
      } catch (error) {
        if (signal.aborted) throw signal.reason;
        const code = record(error) && typeof error.code === 'string' ? error.code : 'UNAVAILABLE';
        await this.finish(lease, 'FAILED', code, generated.dispatch.state, undefined, generated.usage);
        return;
      }
    }
    if (initialReadDecision.success || !parsedActionDecision.success || parsedActionDecision.data.kind !== 'CHAT') {
      const answer = companionDraftAnswerSchema.parse({ groundingStatus: 'GENERAL', blocks: [{
        text: 'Trong phiên bản hiện tại, Trợ lý học tập hỗ trợ hỏi đáp và tra cứu Skill công khai. Để lập hoặc chỉnh sửa My Roadmap, bạn hãy dùng lệnh /create-roadmap hoặc nút Tạo lộ trình ngay trong khung chat.',
        evidence: 'GENERAL', citationRefs: [],
      }] });
      const fallbackUse = this.evaluateResearchUseForAnswer(resolvedResearch, undefined, '', 'ACTION_NOT_CHAT');
      await this.finish(lease, 'COMPLETED', undefined, generated.dispatch.state, answer, generated.usage, bundle, historyTruncated,
        undefined, undefined, catalogLookup ? 'CATALOG_LOOKUP' : undefined, undefined, undefined, answerProviderMode, fallbackUse);
      return;
    }
    const researchUse = this.evaluateResearchUseForAnswer(
      resolvedResearch,
      generated.truncated ? undefined : generated.researchUseSelection,
      generated.answer.blocks.map((block) => block.text).join('\n'),
      generated.truncated ? 'PROVIDER_CONTEXT_TRUNCATED' : undefined,
    );
    const actionDecision = parsedActionDecision.data;
    if (isProviderMode(this.config.mode) && hasGroundedContent(generated.answer) && bundle.passages.length === 0) {
      await this.finish(lease, 'FAILED', 'PROVIDER_RESPONSE_INVALID', 'SENT', undefined, generated.usage);
      return;
    }

    const projectionBudget = Math.max(1, this.config.turnTimeoutMs - 1);
    const projectionSignal = timeoutSignal(signal, projectionBudget);
    const finalContextSummary = resolvedContexts?.contexts.map((context) => ({ ref: context.ref, title: context.title.slice(0, 200),
      providerDisposition: context.ref.kind === 'MY_ROADMAP' ? 'LOCAL_ONLY' as const : context.providerDisposition }));
    try {
      const projected = await this.projectStoredAnswer({ answer: generated.answer, knowledgeBundle: bundle }, projectionSignal.signal,
        actor, contextRefs, contextCitations);
      if (hasGroundedContent(generated.answer) && projected.groundingStatus === 'SOURCE_UNAVAILABLE') throw operatorError('SOURCE_UNAVAILABLE', 503);
      const answer = companionDraftAnswerSchema.parse({ ...generated.answer, actionDecision });
      await this.finish(lease, 'COMPLETED', undefined, generated.dispatch.state, answer, generated.usage, bundle,
        historyTruncated || generated.truncated === true, undefined, finalContextSummary, undefined, undefined, undefined, answerProviderMode, researchUse);
      if (cacheQueryEligible) {
        void this.optimizer.setCachedCompanionAnswer({
          capability: 'companion-text',
          query: text,
          profileVersion: row.conversation.profileVersion,
          contentVersion: 'catalog-general-v1',
          answer,
          truncated: generated.truncated,
        });
      }
    } catch {
      await this.finish(lease, 'FAILED', 'SOURCE_UNAVAILABLE', generated.dispatch.state, undefined, generated.usage);
    } finally {
      projectionSignal.close();
    }
  }

  private async prepareDispatch(lease: CompanionLease, phaseRequest?: { phase: CompanionProviderPhase; requestId: string;
    inputHash: string; cachedCheckpointHash?: string }): Promise<CompanionBudgetJournal | undefined> {
    return this.prisma.$transaction(async (tx) => {
      await operatorAdmissionLock(tx);
      const turn = await lockCompanionTurn(tx, lease.turnId);
      assertCompanionLease(turn, lease);
      const conversation = await tx.learningCompanionConversation.findUnique({ where: { id: turn.conversationId },
        select: { termsVersion: true, profileVersion: true } });
      if (!conversation) throw operatorError('STALE_TASK');
      await this.assertAccountConsent(turn.ownerId, conversation.termsVersion, conversation.profileVersion, tx);
      if (!isProviderMode(this.config.mode) || !this.config.enabled) throw operatorError('UNAVAILABLE', 503);
      const existing = parseBudgetJournal(turn.usageJournal);
      const correlationId = safeCompanionTraceId(record(turn.input) ? turn.input.traceId : undefined, turn.id);
      if (turn.usageJournal !== null && turn.usageJournal !== undefined && !existing) throw operatorError('INTEGRITY_FAILURE');
      let journal: CompanionBudgetJournal;
      if (!phaseRequest) {
        journal = existing ?? { requestId: deriveCompanionCapabilityRequestId(lease.ownerId, lease.turnId), phase: 'NOT_SENT' };
      } else {
        if (!UUID_PATTERN.test(phaseRequest.requestId) || !/^[a-f0-9]{64}$/u.test(phaseRequest.inputHash)
          || phaseRequest.cachedCheckpointHash !== undefined && (phaseRequest.phase !== 'SYNTHESIZE'
            || !/^[a-f0-9]{64}$/u.test(phaseRequest.cachedCheckpointHash))) throw operatorError('INVALID_INPUT');
        const firstRequestIds = new Set([deriveCompanionCapabilityRequestId(lease.ownerId, lease.turnId),
          deriveCompanionReadRequestId(lease.ownerId, lease.turnId, 'DECIDE')]);
        const requests: CompanionReadJournalRequest[] = existing && 'version' in existing
          ? existing.requests.map((request) => ({ ...request, attemptIds: [...request.attemptIds] }))
          : existing?.phase === 'NOT_SENT'
            ? [{ phase: 'DECIDE', requestId: existing.requestId, inputHash: phaseRequest.inputHash, dispatchCertainty: 'UNKNOWN',
              attemptIds: [], reservedUsdMicros: '0', actualUsdMicros: '0', inputTokens: 0, outputTokens: 0 }]
            : [];
        const prior = requests.find((request) => request.phase === phaseRequest.phase);
        if (prior) {
          if (prior.requestId !== phaseRequest.requestId || prior.inputHash !== phaseRequest.inputHash
            || prior.dispatchCertainty !== 'NOT_SENT') throw operatorError('UNKNOWN_OUTCOME');
        } else {
          const previous = requests.at(-1);
          const firstSynthesize = !previous && phaseRequest.phase === 'SYNTHESIZE';
          if (firstSynthesize) {
            const result = record(turn.result) ? turn.result : undefined;
            const rawCheckpoint = result?.readCheckpoint;
            const checkpoint = storedReadCheckpoint(result);
            if (turn.usageJournal !== null && turn.usageJournal !== undefined
              || phaseRequest.requestId !== deriveCompanionReadRequestId(lease.ownerId, lease.turnId, 'SYNTHESIZE')
              || !phaseRequest.cachedCheckpointHash || !record(rawCheckpoint)
              || serviceBodyHash(rawCheckpoint) !== phaseRequest.cachedCheckpointHash
              || !checkpoint || !cachedPublicSelectionReady(checkpoint)) throw operatorError('INTEGRITY_FAILURE');
            const target = await this.lockCompositionTarget(tx, lease);
            if (!target.linked || !target.composition) throw operatorError('INTEGRITY_FAILURE');
          }
          const nextAllowed = firstSynthesize || (!previous ? phaseRequest.phase === 'DECIDE'
            : previous.phase === 'DECIDE' ? ['INITIAL_ADVANCED', 'REFINE'].includes(phaseRequest.phase)
              : previous.phase === 'INITIAL_ADVANCED' ? ['REFINE', 'SYNTHESIZE'].includes(phaseRequest.phase)
                : previous.phase === 'REFINE' && phaseRequest.phase === 'SYNTHESIZE');
          if (requests.length >= 3 || !nextAllowed
            || requests.some((request) => request.requestId === phaseRequest.requestId)
            || requests.length === 0 && phaseRequest.phase === 'DECIDE' && !firstRequestIds.has(phaseRequest.requestId)
            || previous?.dispatchCertainty === 'UNKNOWN'
            || previous !== undefined && previous.dispatchCertainty !== 'SENT') {
            throw operatorError('INTEGRITY_FAILURE');
          }
          requests.push({ phase: phaseRequest.phase, requestId: phaseRequest.requestId, inputHash: phaseRequest.inputHash,
            dispatchCertainty: 'UNKNOWN', attemptIds: [], reservedUsdMicros: '0',
            actualUsdMicros: '0', inputTokens: 0, outputTokens: 0 });
        }
        const active = requests.find((request) => request.phase === phaseRequest.phase)!;
        journal = { version: 2, requestId: active.requestId, phase: journalDispatchState(existing), activePhase: phaseRequest.phase,
          requests, totals: readJournalTotals(requests), providerMode: this.config.mode };
        journal.phase = journalDispatchState(journal);
      }
      journal = { ...journal, correlationId };
      const updated = await tx.learningCompanionTurn.updateMany({ where: { id: turn.id, writerGeneration: lease.writerGeneration,
        leaseToken: lease.leaseToken, workerSlot: lease.workerSlot, status: 'RUNNING' }, data: {
        usageJournal: operatorJson({ ...journal, providerMode: this.config.mode }),
        dispatchState: journalDispatchState(journal),
      } });
      if (!updated.count) throw operatorError('STALE_TASK');
      return journal;
    }, { timeout: 15_000 });
  }

  private async claimInferenceFallback(lease: CompanionLease, sourceRequestId: string, generation: CompanionGenerationInput,
    sourcePhase: CompanionProviderPhase | 'INITIAL', sourceUsage: OperatorUsage | undefined, deadlineAt: string,
    restartSafe: boolean, readInput?: CompanionReadDecisionInputV1): Promise<CompanionBudgetJournalV3 | undefined> {
    if (!this.provider.getBackupConsentProfile
      || !this.provider.getUsageProjection || !this.provider.lookupBackupRequest || !restartSafe
      || Date.parse(deadlineAt) - Date.now() <= COMPANION_PROVIDER_RESERVE_MS) return undefined;
    const initial = await this.prisma.learningCompanionTurn.findUnique({ where: { id: lease.turnId } });
    if (!initial || initial.status !== 'RUNNING' || initial.payloadExpiresAt <= new Date()) return undefined;
    const resultExists = initial.result !== null && initial.result !== undefined
      && (initial.result as any)?.constructor?.name !== 'DbNull';
    const checkpoint = readInput && resultExists ? storedReadCheckpoint(initial.result) : undefined;
    if (resultExists && (!readInput || !checkpoint
      || serviceBodyHash(checkpoint.observations) !== serviceBodyHash(readInput.observations)
      || serviceBodyHash(checkpoint.passages ?? []) !== serviceBodyHash(generation.passages)
      || serviceBodyHash(checkpoint.requestedRefs ?? []) !== serviceBodyHash(readInput.requestedRefs ?? []))) return undefined;
    const input = record(initial.input) ? initial.input : undefined;
    const text = jsonText(initial.input);
    const refs = Array.isArray(input?.contextRefs) ? input.contextRefs : [];
    if (!input || !text) return undefined;
    if (readInput && (sourcePhase !== readInput.phase || !this.backupReadIsPublic(readInput))) return undefined;
    if (generation.passages.some((passage) => !record(passage) || passage.access !== 'PUBLIC' || passage.providerUseEligible !== true)) return undefined;
    const actionCandidate = (isAppendRequestCandidate(text) || isCloneRequestCandidate(text) || isAmbiguousActionRequest(text))
      && !isAssentQuery(text) && !isDissentQuery(text) && !isUnsupportedCandidate(text);
    if (input.mode === 'PRACTICE' || input.imageRefs !== undefined || input.kind === 'ACTION_HANDOFF'
      || actionCandidate || isReadMyRoadmapsRequest(text) || refs.some((ref) => !record(ref)
        || !['PUBLIC_ROADMAP', 'SKILL_ROADMAP', 'ITEM'].includes(String(ref.kind)))) return undefined;
    const grant = record(input.backupConsent) ? input.backupConsent : undefined;
    if (!grant || grant.accepted !== true) return undefined;
    const profile = await this.provider.getBackupConsentProfile();
    if (!profile || grant.profileVersion !== profile.profileVersion || grant.termsVersion !== profile.termsVersion) return undefined;
    let sourceProjection: Awaited<ReturnType<NonNullable<CompanionAnswerGenerator['getUsageProjection']>>>;
    try { sourceProjection = await this.provider.getUsageProjection(sourceRequestId); } catch { return undefined; }
    const failure = sourceProjection.providerFailure;
    if (!failure || sourceProjection.dispatchCertainty !== 'NOT_SENT') return undefined;
    const origin = failure.errorOrigin === 'NETWORK' && failure.category === 'TRANSPORT_FAILURE' ? 'PROVIDER' : failure.errorOrigin;
    if (classifyInferenceFallback({ switchConsumed: false, restartSafe: true, routeAuthorized: true, budgetReady: true,
      sourceHasResult: false, failure: { provider: failure.provider, origin, category: failure.category,
        httpStatus: failure.providerStatus, phase: failure.phase, dispatchCertainty: sourceProjection.dispatchCertainty } }) !== 'ELIGIBLE') return undefined;
    const reasonCode: InferenceFallbackV1['reasonCode'] = failure.category === 'RATE_LIMIT_EXCEEDED'
      || failure.category === 'DAILY_QUOTA_EXCEEDED' || failure.providerStatus === 429 ? 'PROVIDER_QUOTA'
      : failure.category === 'TRANSPORT_FAILURE' ? 'PROVIDER_TRANSPORT_UNCERTAIN' : 'PROVIDER_UNAVAILABLE';
    const sourceJournal = parseBudgetJournal(initial.usageJournal);
    if (!sourceJournal || isCompanionFallbackJournalV3(sourceJournal)) return undefined;
    const sourceIsV2 = isCompanionBudgetJournalV2(sourceJournal);
    const sourceActivePhase: CompanionProviderPhase = sourceIsV2 ? sourceJournal.activePhase : 'DECIDE';
    const sourceRequests: CompanionReadJournalRequest[] = sourceIsV2
      ? sourceJournal.requests.map((request) => request.requestId === sourceRequestId ? { ...request,
        dispatchCertainty: companionReadRequestCertainty(sourceProjection),
        attemptIds: [...new Set([...request.attemptIds, ...sourceProjection.attemptIds])].slice(0, 8),
        reservedUsdMicros: BigInt(sourceProjection.reservedUsdMicros) > BigInt(request.reservedUsdMicros)
          ? sourceProjection.reservedUsdMicros : request.reservedUsdMicros,
        actualUsdMicros: BigInt(sourceProjection.actualUsdMicros) > BigInt(request.actualUsdMicros)
          ? sourceProjection.actualUsdMicros : request.actualUsdMicros,
        ...(sourceUsage ? { inputTokens: sourceUsage.inputTokens, outputTokens: sourceUsage.outputTokens } : {}) } : { ...request })
      : [{ phase: 'DECIDE', requestId: sourceJournal.requestId, inputHash: serviceBodyHash(generation),
        dispatchCertainty: companionReadRequestCertainty(sourceProjection),
        attemptIds: sourceProjection.attemptIds.slice(0, 8), reservedUsdMicros: sourceProjection.reservedUsdMicros,
        actualUsdMicros: sourceProjection.actualUsdMicros, inputTokens: sourceUsage?.inputTokens ?? 0,
        outputTokens: sourceUsage?.outputTokens ?? 0 }];
    if (!sourceRequests.some((request) => request.requestId === sourceRequestId)) return undefined;
    const backupPhase: CompanionProviderPhase = sourcePhase === 'INITIAL' ? 'DECIDE'
      : sourcePhase === 'INITIAL_ADVANCED' ? 'INITIAL_ADVANCED' : sourcePhase;
    const decisionIndex = sourcePhase === 'DECIDE' ? 1 : sourcePhase === 'REFINE' ? 2 : sourcePhase === 'SYNTHESIZE' ? 3 : 1;
    const backupRequestId = deriveFallbackCapabilityRequestId('COMPANION', lease.turnId, sourcePhase, decisionIndex);
    const backupRequests: CompanionReadJournalRequest[] = [{ phase: backupPhase, requestId: backupRequestId,
      inputHash: serviceBodyHash({ input: readInput ?? generation, sourceRequestId, backupProfileVersion: profile.profileVersion,
        backupTermsVersion: profile.termsVersion }), dispatchCertainty: 'NOT_SENT', attemptIds: [], reservedUsdMicros: '0',
      actualUsdMicros: '0', inputTokens: 0, outputTokens: 0 }];
    const sourceTotals = readJournalTotals(sourceRequests);
    const backupTotals = readJournalTotals(backupRequests);
    const inferenceFallback = inferenceFallbackV1Schema.parse({ version: 1, workflowAttempt: 1, switchConsumed: true,
      activeProvider: profile.provider ?? 'groq', sourceRequestId, backupRootRequestId: backupRequestId, activeRequestId: backupRequestId,
      sourceRevision: initial.revision, claimedAt: new Date().toISOString(), reasonCode, state: 'RUNNING',
      sourceRequestIds: sourceRequests.map((request) => request.requestId), backupRequestIds: [backupRequestId] });
    const journalClaim: CompanionBudgetJournalV3 = { version: 3, requestId: backupRequestId, phase: 'UNKNOWN',
      activePhase: backupPhase, sourceActivePhase, requests: sourceRequests, sourceTotals, backupRequests, backupTotals,
      totals: readJournalTotals([...sourceRequests, ...backupRequests]), inferenceFallback, providerMode: this.config.mode };
    const expectedJournalHash = serviceBodyHash(initial.usageJournal ?? null);
    const persistedClaim = await this.prisma.$transaction(async (tx) => {
      await operatorAdmissionLock(tx);
      const turn = await lockCompanionTurn(tx, lease.turnId);
      assertCompanionLease(turn, lease);
      const persistedInput = record(turn.input) ? turn.input : undefined;
      const currentJournal = parseBudgetJournal(turn.usageJournal);
      const currentGrant = record(persistedInput?.backupConsent) ? persistedInput.backupConsent : undefined;
      if (turn.status !== 'RUNNING' || turn.revision !== initial.revision || turn.payloadExpiresAt <= new Date()
        || serviceBodyHash(turn.usageJournal ?? null) !== expectedJournalHash || !persistedInput
        || serviceBodyHash(persistedInput) !== serviceBodyHash(input) || !currentGrant || currentGrant.accepted !== true
        || currentGrant.profileVersion !== profile.profileVersion || currentGrant.termsVersion !== profile.termsVersion
        || !currentJournal || isCompanionFallbackJournalV3(currentJournal) || currentJournal.requestId !== sourceJournal.requestId
        || isCompanionBudgetJournalV2(currentJournal) && currentJournal.activePhase !== sourceActivePhase
        || !('version' in currentJournal) && currentJournal.requestId !== sourceRequestId
        || !this.config.enabled || !isProviderMode(this.config.mode)) return undefined;
      const updated = await tx.learningCompanionTurn.updateMany({ where: { id: turn.id, ownerId: lease.ownerId,
        conversationId: lease.conversationId, writerGeneration: lease.writerGeneration, leaseToken: lease.leaseToken,
        workerSlot: lease.workerSlot, revision: turn.revision, status: 'RUNNING' }, data: {
        usageJournal: operatorJson(journalClaim), dispatchState: 'UNKNOWN',
      } });
      return updated.count === 1 ? journalClaim : undefined;
    }, { timeout: 15_000 });
    if (persistedClaim) lease.inferenceFallbackRootRequestId = persistedClaim.inferenceFallback.backupRootRequestId;
    return persistedClaim;
  }

  private async dispatchClaimedBackupReadDecision(lease: CompanionLease, journal: CompanionBudgetJournalV3,
    input: CompanionReadDecisionInputV1, signal: AbortSignal, revision: number, traceId: string, deadlineAt: string,
    readsUsed: number) {
    if (!this.provider.getBackupConsentProfile || !this.provider.lookupBackupReadRequest || !this.provider.generateReadDecision
      || journal.activePhase !== input.phase || !this.backupReadIsPublic(input)) {
      throw operatorError('UNAVAILABLE', 503);
    }
    const current = await this.prisma.learningCompanionTurn.findUnique({ where: { id: lease.turnId }, select: { input: true, payloadExpiresAt: true } });
    const persistedInput = record(current?.input) ? current.input : undefined;
    const grant = record(persistedInput?.backupConsent) ? persistedInput.backupConsent : undefined;
    const profile = await this.provider.getBackupConsentProfile();
    if (signal.aborted || !current || current.payloadExpiresAt <= new Date() || Date.parse(deadlineAt) <= Date.now()
      || !grant || grant.accepted !== true || !profile || grant.profileVersion !== profile.profileVersion
      || grant.termsVersion !== profile.termsVersion) throw operatorError('CONSENT_STALE');
    const activeRequest = journal.inferenceFallback.activeRequestId;
    const backup = journal.backupRequests.find((request) => request.requestId === activeRequest);
    const source = journal.requests.find((request) => request.requestId === journal.inferenceFallback.sourceRequestId);
    const expectedHash = serviceBodyHash({ input, sourceRequestId: journal.inferenceFallback.sourceRequestId,
      backupProfileVersion: profile.profileVersion, backupTermsVersion: profile.termsVersion });
    if (!backup || activeRequest !== deriveFallbackCapabilityRequestId('COMPANION', lease.turnId, input.phase,
      ({ DECIDE: 1, REFINE: 2, SYNTHESIZE: 3 } as const)[input.phase])
      || backup.phase !== input.phase || backup.inputHash !== expectedHash || backup.dispatchCertainty !== 'NOT_SENT'
      || backup.attemptIds.length !== 0 || backup.reservedUsdMicros !== '0' || backup.actualUsdMicros !== '0'
      || !source || source.requestId !== deriveCompanionReadRequestId(lease.ownerId, lease.turnId, source.phase)
      || !this.backupReadSourceCanResume(source)
      || (source.phase === input.phase && source.inputHash !== serviceBodyHash(input))) throw operatorError('UNKNOWN_OUTCOME');
    const prior = await this.provider.lookupBackupReadRequest(activeRequest);
    if (prior.state === 'SETTLED') return prior.result;
    if (prior.state === 'FAILED') {
      if (prior.dispatchState === 'NOT_SENT') throw Object.assign(new Error('UNAVAILABLE'), { notDispatched: true });
      throw operatorError('UNKNOWN_OUTCOME');
    }
    if (prior.state !== 'ABSENT') throw operatorError('UNKNOWN_OUTCOME');
    const expectedFingerprint = publicSnapshotFingerprintOf(input.observations);
    if (input.observations.length && (readsUsed >= 8 || expectedFingerprint === undefined || input.observations.some(({ page }) =>
      (page.status !== 'OK' && page.status !== 'NO_MATCH') || page.provenance.owner !== 'COURSE'
      || page.provenance.exportDisposition !== 'GENERAL' || page.provenance.revisionOrFingerprint !== expectedFingerprint))) {
      throw operatorError('SOURCE_UNAVAILABLE');
    }
    if (input.observations.length) {
      if (!await this.reserveCompositionReadForTurn(lease, randomUUID())) throw operatorError('QUOTA_EXCEEDED');
      const publicPage = this.parseReadObservation('search_public_roadmaps', { limit: 1 },
        await this.publicPageReader({ limit: 1 }, signal));
      if (!publicPage || signal.aborted || Date.parse(deadlineAt) <= Date.now()
        || publicSnapshotFingerprintOf([publicPage]) !== expectedFingerprint) throw operatorError('SOURCE_UNAVAILABLE');
    }
    if (!await this.markBackupDispatch(lease, activeRequest)) throw operatorError('STALE_TASK');
    const beforeSend = await this.provider.lookupBackupReadRequest(activeRequest);
    if (beforeSend.state === 'SETTLED') return beforeSend.result;
    if (beforeSend.state === 'FAILED') {
      if (beforeSend.dispatchState === 'NOT_SENT') throw Object.assign(new Error('UNAVAILABLE'), { notDispatched: true });
      throw operatorError('UNKNOWN_OUTCOME');
    }
    if (beforeSend.state !== 'ABSENT') throw operatorError('UNKNOWN_OUTCOME');
    return this.provider.generateReadDecision(input, signal, { actorId: lease.ownerId, conversationId: lease.conversationId,
      turnId: lease.turnId, requestId: activeRequest, turnRevision: revision,
      generation: ({ DECIDE: 1, REFINE: 2, SYNTHESIZE: 3 } as const)[input.phase], dataPolicy: 'GENERAL', traceId,
      deadlineAt, provider: profile.provider ?? 'groq', backupConsent: { accepted: true, profileVersion: profile.profileVersion,
        termsVersion: profile.termsVersion } });
  }

  private backupReadSourceCanResume(source: CompanionReadJournalRequest): boolean {
    return source.dispatchCertainty === 'NOT_SENT';
  }

  private backupReadIsPublic(input: CompanionReadDecisionInputV1): boolean {
    return input.allowedTools.every(name => name === 'search_public_roadmaps' || name === 'read_public_roadmap')
      && !input.generation.actionOptions && input.generation.readView?.searchCapability !== 'search_owned_roadmaps'
      && input.displayedRefs.every(ref => ref.kind !== 'MY_ROADMAP')
      && input.requestedRefs?.every(ref => ref.kind !== 'MY_ROADMAP') !== false
      && input.generation.passages.every(passage => passage.access === 'PUBLIC' && passage.providerUseEligible === true)
      && input.observations.every(({ page }) => (page.status === 'OK' || page.status === 'NO_MATCH')
        && page.provenance.owner === 'COURSE' && page.provenance.exportDisposition === 'GENERAL');
  }

  private async advanceBackupRead(lease: CompanionLease, journal: CompanionBudgetJournalV3, input: CompanionReadDecisionInputV1,
    requestId: string): Promise<CompanionBudgetJournalV3 | undefined> {
    if (!this.backupReadIsPublic(input) || journal.inferenceFallback.state !== 'RUNNING'
      || (journal.activePhase === 'DECIDE' ? input.phase !== 'REFINE' : journal.activePhase !== 'REFINE' || input.phase !== 'SYNTHESIZE')) return undefined;
    const profile = await this.provider.getBackupConsentProfile?.();
    if (!profile) return undefined;
    const prior = await this.provider.lookupBackupReadRequest?.(journal.inferenceFallback.activeRequestId);
    if (prior?.state !== 'SETTLED') return undefined;
    const reconciled = await this.reconcileFallbackJournal(journal);
    if (reconciled.backupRequests.at(-1)?.dispatchCertainty !== 'SENT') return undefined;
    return this.prisma.$transaction(async tx => {
      const turn = await lockCompanionTurn(tx, lease.turnId);
      assertCompanionLease(turn, lease);
      const current = parseBudgetJournal(turn.usageJournal);
      if (!isCompanionFallbackJournalV3(current) || serviceBodyHash(current) !== serviceBodyHash(journal)
        || current.inferenceFallback.backupRootRequestId !== lease.inferenceFallbackRootRequestId) return undefined;
      const backupRequests: CompanionReadJournalRequest[] = [...reconciled.backupRequests, {
        phase: input.phase, requestId, inputHash: serviceBodyHash({ input, sourceRequestId: journal.inferenceFallback.sourceRequestId,
          backupProfileVersion: profile.profileVersion, backupTermsVersion: profile.termsVersion }),
        dispatchCertainty: 'NOT_SENT', attemptIds: [], reservedUsdMicros: '0', actualUsdMicros: '0', inputTokens: 0, outputTokens: 0,
      }];
      const next = { ...reconciled, activePhase: input.phase, requestId, backupRequests, backupTotals: readJournalTotals(backupRequests),
        inferenceFallback: inferenceFallbackV1Schema.parse({ ...journal.inferenceFallback, activeRequestId: requestId,
          backupRequestIds: backupRequests.map(attempt => attempt.requestId) }) };
      await tx.learningCompanionTurn.update({ where: { id: turn.id }, data: { usageJournal: operatorJson(next) } });
      return next;
    }, { timeout: 15_000 });
  }

  private async markBackupDispatch(lease: CompanionLease, requestId: string): Promise<CompanionBudgetJournalV3 | undefined> {
    return this.prisma.$transaction(async (tx) => {
      await operatorAdmissionLock(tx);
      const turn = await lockCompanionTurn(tx, lease.turnId);
      assertCompanionLease(turn, lease);
      const journal = parseBudgetJournal(turn.usageJournal);
      if (!isCompanionFallbackJournalV3(journal) || journal.inferenceFallback.state !== 'RUNNING'
        || journal.inferenceFallback.activeRequestId !== requestId || turn.status !== 'RUNNING'
        || turn.payloadExpiresAt <= new Date() || !this.config.enabled || !isProviderMode(this.config.mode)) return undefined;
      const backupRequests = journal.backupRequests.map((request) => request.requestId === requestId
        ? { ...request, dispatchCertainty: 'UNKNOWN' as const } : request);
      const next: CompanionBudgetJournalV3 = { ...journal, backupRequests, backupTotals: readJournalTotals(backupRequests),
        totals: readJournalTotals([...journal.requests, ...backupRequests]),
        phase: journalDispatchState({ ...journal, backupRequests }) };
      const updated = await tx.learningCompanionTurn.updateMany({ where: { id: turn.id, writerGeneration: lease.writerGeneration,
        leaseToken: lease.leaseToken, workerSlot: lease.workerSlot, status: 'RUNNING' }, data: {
        usageJournal: operatorJson(next), dispatchState: next.phase,
      } });
      return updated.count === 1 ? next : undefined;
    }, { timeout: 15_000 });
  }

  private async dispatchClaimedBackup(lease: CompanionLease, journal: CompanionBudgetJournalV3,
    generation: CompanionGenerationInput, signal: AbortSignal, revision: number, traceId: string, deadlineAt: string) {
    if (!this.provider.getBackupConsentProfile || !this.provider.lookupBackupRequest) throw operatorError('UNAVAILABLE', 503);
    const current = await this.prisma.learningCompanionTurn.findUnique({ where: { id: lease.turnId }, select: { input: true, payloadExpiresAt: true } });
    const input = record(current?.input) ? current.input : undefined;
    const grant = record(input?.backupConsent) ? input.backupConsent : undefined;
    const profile = await this.provider.getBackupConsentProfile();
    if (signal.aborted || !current || current.payloadExpiresAt <= new Date() || Date.parse(deadlineAt) <= Date.now()
      || !grant || grant.accepted !== true || !profile || grant.profileVersion !== profile.profileVersion
      || grant.termsVersion !== profile.termsVersion) throw operatorError('CONSENT_STALE');
    const activeRequest = journal.inferenceFallback.activeRequestId;
    const prior = await this.provider.lookupBackupRequest(activeRequest);
    if (prior.state === 'SETTLED') return prior.result;
    if (prior.state === 'FAILED') {
      if (prior.dispatchState === 'NOT_SENT') throw Object.assign(new Error('UNAVAILABLE'), { notDispatched: true });
      throw operatorError('UNKNOWN_OUTCOME');
    }
    if (prior.state !== 'ABSENT') throw operatorError('UNKNOWN_OUTCOME');
    const marked = await this.markBackupDispatch(lease, activeRequest);
    if (!marked) throw operatorError('STALE_TASK');
    const beforeSend = await this.provider.lookupBackupRequest(activeRequest);
    if (beforeSend.state === 'SETTLED') return beforeSend.result;
    if (beforeSend.state === 'FAILED') {
      if (beforeSend.dispatchState === 'NOT_SENT') throw Object.assign(new Error('UNAVAILABLE'), { notDispatched: true });
      throw operatorError('UNKNOWN_OUTCOME');
    }
    if (beforeSend.state !== 'ABSENT') throw operatorError('UNKNOWN_OUTCOME');
    return this.provider.generateCompanionAnswer(generation, signal, undefined, {
      actorId: lease.ownerId, conversationId: lease.conversationId, turnId: lease.turnId, requestId: activeRequest,
      turnRevision: revision, traceId, deadlineAt, phase: journal.activePhase === 'INITIAL_ADVANCED' ? 'INITIAL_ADVANCED' : 'INITIAL',
      provider: profile.provider ?? 'groq', backupConsent: { accepted: true, profileVersion: profile.profileVersion, termsVersion: profile.termsVersion },
    });
  }

  private async resolvePriorJoinedResearch(
    actor: TaskActor,
    conversationId: string,
    previousTurns: readonly LearningCompanionTurn[],
    includeContext: boolean,
    signal: AbortSignal,
  ): Promise<{ contextItems: CompanionResearchContextItem[]; unavailableIgnored: ResearchUseV1[] }> {
    const handoffs: ResearchHandoffV1[] = [];
    const seenChildIds = new Set<string>();
    for (const turn of previousTurns) {
      // UC1/UC3 boundary (§7.3): never ingest delegated RESEARCH_RESULT turns into future-turn inference
      if (record(turn.input) && turn.input.kind === 'RESEARCH_RESULT') continue;
      if (record(turn.result) && record(turn.result.presentation) && turn.result.presentation.kind !== 'CHAT') continue;
      if (!record(turn.result) || !record(turn.result.researchHandoff)) continue;
      const parsed = researchHandoffV1Schema.safeParse(turn.result.researchHandoff);
      if (!parsed.success || !record(turn.input) || turn.input.researchTaskId !== parsed.data.childTaskId
        || turn.requestId !== parsed.data.parentRequestId || seenChildIds.has(parsed.data.childTaskId)) continue;
      seenChildIds.add(parsed.data.childTaskId);
      handoffs.push(parsed.data);
      if (handoffs.length >= 3) break;
    }
    if (handoffs.length === 0) {
      return { contextItems: [], unavailableIgnored: [] };
    }
    if (!includeContext) {
      return {
        contextItems: [],
        unavailableIgnored: handoffs.map((handoff) => researchUseV1Schema.parse({
          version: 1,
          childTaskId: handoff.childTaskId,
          resultHash: handoff.resultHash,
          workflowEpoch: handoff.workflowEpoch,
          disposition: 'IGNORED',
          usedFindingIds: [],
          decisionEffect: 'NONE',
          ignoredReason: 'NOT_EXPLICITLY_REQUESTED',
        })),
      };
    }
    const researchModel = this.prisma.researchTask;
    const rows = typeof researchModel?.findMany === 'function'
      ? await researchModel.findMany({
          where: {
            id: { in: handoffs.map((h) => h.childTaskId) },
            ownerId: actor.userId,
            conversationId,
            delegationId: null,
            handoffStatus: 'JOINED',
            status: { in: ['COMPLETED', 'PARTIAL'] },
            workingExpiresAt: { gt: new Date() },
          },
          select: {
            id: true,
            ownerId: true,
            conversationId: true,
            status: true,
            handoffStatus: true,
            workflowEpoch: true,
            resultHash: true,
            evidence: true,
            result: true,
            workingExpiresAt: true,
          },
        })
      : [];
    const rowById = new Map(rows.map((r) => [r.id, r]));
    const contextItems: CompanionResearchContextItem[] = [];
    const unavailableIgnored: ResearchUseV1[] = [];
    const now = new Date();

    for (const handoff of handoffs) {
      const task = rowById.get(handoff.childTaskId);
      const parsedRes = task ? researchResultV1Schema.safeParse(task.result) : { success: false as const };
      const parsedEvidence = task && Array.isArray(task.evidence)
        ? z.array(researchEvidenceV1Schema).safeParse(task.evidence)
        : { success: false as const };
      const computedHash = task && parsedRes.success ? serviceBodyHash(task.result) : undefined;
      const valid =
        Boolean(task) &&
        task!.ownerId === actor.userId &&
        task!.conversationId === conversationId &&
        task!.handoffStatus === 'JOINED' &&
        (task!.status === 'COMPLETED' || task!.status === 'PARTIAL') &&
        task!.workingExpiresAt instanceof Date &&
        task!.workingExpiresAt > now &&
        task!.workflowEpoch === handoff.workflowEpoch &&
        task!.resultHash === handoff.resultHash &&
        computedHash === handoff.resultHash &&
        parsedRes.success &&
        parsedEvidence.success;

      if (!valid || !parsedRes.success || !parsedEvidence.success) {
        unavailableIgnored.push(
          researchUseV1Schema.parse({
            version: 1,
            childTaskId: handoff.childTaskId,
            resultHash: handoff.resultHash,
            workflowEpoch: handoff.workflowEpoch,
            disposition: 'IGNORED',
            usedFindingIds: [],
            decisionEffect: 'NONE',
            ignoredReason: 'RESEARCH_UNAVAILABLE_OR_STALE',
          }),
        );
        continue;
      }

      const allowedFindingIds = new Set(handoff.usedFindingIds);
      const sourcesById = new Map(parsedRes.data.sources.map((source) => [source.evidenceId, source]));
      const evidenceById = new Map(parsedEvidence.data.map((item) => [item.evidenceId, item]));
      const acceptedEvidenceIds = new Set(handoff.acceptedEvidenceIds);
      const canonicalSourcesMatch = handoff.acceptedEvidenceIds.length === sourcesById.size
        && handoff.acceptedEvidenceIds.every((evidenceId) => {
          const source = sourcesById.get(evidenceId);
          const evidence = evidenceById.get(evidenceId);
          return Boolean(source && evidence && source.publisherKey === evidence.publisherKey && source.title === evidence.title
            && source.url === evidence.normalizedUrl && source.entityId === evidence.entityId && source.rightsRef === evidence.rightsRef
            && isResearchEvidenceProviderExportable(evidence));
        });
      let currentCatalog: RoadmapCatalogSnapshot | undefined;
      if (canonicalSourcesMatch && [...acceptedEvidenceIds].some((evidenceId) => evidenceById.get(evidenceId)?.sourceKind === 'NEXEDU_PUBLIC')) {
        try {
          currentCatalog = await getPublicRoadmapCatalog(signal, { fresh: true });
        } catch {
          currentCatalog = undefined;
        }
      }
      const catalogOwnershipMatches = [...acceptedEvidenceIds].every((evidenceId) => {
        const item = evidenceById.get(evidenceId);
        if (item?.sourceKind !== 'NEXEDU_PUBLIC') return true;
        const slug = item.normalizedUrl?.match(/^\/roadmaps\/([a-z0-9]+(?:-[a-z0-9]+)*)$/iu)?.[1];
        const roadmap = currentCatalog?.dataset.roadmaps.find((candidate) => candidate.id === item.entityId);
        return Boolean(slug && roadmap && roadmap.slug === slug
          && (roadmap.status === 'SUPPORTED' || roadmap.status === 'PREVIEW'));
      });
      if (!canonicalSourcesMatch || !catalogOwnershipMatches || acceptedEvidenceIds.size === 0) {
        unavailableIgnored.push(researchUseV1Schema.parse({
          version: 1,
          childTaskId: handoff.childTaskId,
          resultHash: handoff.resultHash,
          workflowEpoch: handoff.workflowEpoch,
          disposition: 'IGNORED',
          usedFindingIds: [],
          decisionEffect: 'NONE',
          ignoredReason: 'RESEARCH_SOURCE_NOT_EXPORTABLE',
        }));
        continue;
      }

      const findings = parsedRes.data.findings
        .filter((f) => (f.status === 'SUPPORTED' || f.status === 'CONFLICTING') && allowedFindingIds.has(f.findingId)
          && f.evidenceIds.length > 0 && f.evidenceIds.every((evidenceId) => acceptedEvidenceIds.has(evidenceId)))
        .slice(0, 8)
        .map((f) => ({
          findingId: f.findingId,
          claim: f.claim.slice(0, 600),
          status: f.status as 'SUPPORTED' | 'CONFLICTING',
          scopeOrVersion: f.scopeOrVersion.slice(0, 200),
        }));
      const bp = parsedRes.data.blueprint;
      const supportedStack = bp?.stackRecommendations.filter((item) => item.evidenceIds.length > 0
        && item.evidenceIds.every((evidenceId) => acceptedEvidenceIds.has(evidenceId))) ?? [];
      const blueprintSummary = bp
        ? [
            `Pattern: ${bp.architectureOverview.patternName}`,
            ...supportedStack.slice(0, 3).map((s) => `${s.layer}: ${s.recommendedChoice} (${s.tradeoffs})`),
            ...(bp.mvpRoadmap?.inScopeMvp.length ? [`MVP: ${bp.mvpRoadmap.inScopeMvp.slice(0, 4).join('; ')}`] : []),
            ...(bp.mvpRoadmap?.deferredPostMvp.length ? [`Deferred: ${bp.mvpRoadmap.deferredPostMvp.slice(0, 4).join('; ')}`] : []),
          ]
            .join(' | ')
            .slice(0, 1_500)
        : undefined;

      contextItems.push({
        childTaskId: handoff.childTaskId,
        resultHash: handoff.resultHash,
        workflowEpoch: handoff.workflowEpoch,
        disposition: handoff.disposition,
        summary: parsedRes.data.summary.slice(0, 1_500),
        findings,
        ...(blueprintSummary ? { blueprintSummary } : {}),
      });
    }

    return { contextItems, unavailableIgnored };
  }

  private evaluateResearchUseForAnswer(
    resolved: { contextItems: CompanionResearchContextItem[]; unavailableIgnored: ResearchUseV1[] },
    selection?: ResearchUseSelectionV1,
    answerText = '',
    forcedIgnoredReason?: string,
  ): ResearchUseV1[] | undefined {
    if (resolved.contextItems.length === 0 && resolved.unavailableIgnored.length === 0) {
      return undefined;
    }
    const out: ResearchUseV1[] = [];
    for (const item of resolved.contextItems) {
      const parsedSelection = forcedIgnoredReason ? { success: false as const }
        : researchUseSelectionV1Schema.safeParse(selection);
      const selectionMatches = parsedSelection.success
        && parsedSelection.data.childTaskId === item.childTaskId
        && parsedSelection.data.resultHash === item.resultHash;
      const allowedFindingIds = new Set(item.findings.map((finding) => finding.findingId));
      const answerTokens = extractResearchSemanticTokens(answerText);
      const usedFindingIds = selectionMatches
        ? [...new Set(parsedSelection.data.usedFindingIds.filter((findingId) => {
            if (!allowedFindingIds.has(findingId)) return false;
            const finding = item.findings.find((candidate) => candidate.findingId === findingId);
            if (!finding) return false;
            const findingTokens = extractResearchSemanticTokens(`${finding.claim} ${finding.scopeOrVersion}`);
            const overlap = [...findingTokens].filter((token) => answerTokens.has(token)).length;
            return findingTokens.size > 0 && overlap >= Math.min(2, findingTokens.size);
          }))].slice(0, 8)
        : [];
      const decisionEffect = usedFindingIds.length > 0 && selectionMatches ? parsedSelection.data.decisionEffect : 'NONE';
      out.push(
        researchUseV1Schema.parse({
          version: 1,
          childTaskId: item.childTaskId,
          resultHash: item.resultHash,
          workflowEpoch: item.workflowEpoch,
          disposition: usedFindingIds.length > 0 ? 'USED' : 'IGNORED',
          usedFindingIds,
          decisionEffect,
          ...(usedFindingIds.length === 0
            ? { ignoredReason: forcedIgnoredReason ?? (selectionMatches && parsedSelection.data.usedFindingIds.length > 0
              ? 'ANSWER_NOT_SUPPORTED_BY_FINDING'
              : 'NOT_SELECTED_BY_AGENT') }
            : {}),
        }),
      );
    }
    for (const ignored of resolved.unavailableIgnored) {
      if (out.length < 3) out.push(ignored);
    }
    return out;
  }

  private async finish(lease: CompanionLease, status: CompanionTurnView['status'], reason: string | undefined,
    dispatchState: 'NOT_SENT' | 'SENT' | 'UNKNOWN', answer?: CompanionDraftAnswer, usage?: OperatorUsage,
    knowledgeBundle?: CompanionKnowledgeBundle, truncated = false, practice?: CompanionPracticeResult,
    contextSummary?: Array<{ ref: CompanionContextRef; title: string; providerDisposition: CompanionProviderDisposition }>,
    answerPurpose?: CompanionTurnView['answerPurpose'],
    pendingIntent?: CompanionPendingIntent, readState?: CompanionReadStoredState, answerProviderMode?: string,
    researchUse?: ResearchUseV1[],
    pendingDelegation?: {
      origin: TrustedDelegationOrigin;
      decision: DelegationDecisionV1;
      packet: ResearchContextPacketV1;
      disclosure: string;
    }, memoryCandidates?: readonly unknown[], clarification?: CompanionClarificationView) {
    const current = await this.prisma.learningCompanionTurn.findUnique({ where: { id: lease.turnId }, select: { usageJournal: true, result: true } });
    let journal = parseBudgetJournal(current?.usageJournal);
    let projection: Awaited<ReturnType<NonNullable<CompanionAnswerGenerator['getUsageProjection']>>> | undefined;
    let reconciledV2: CompanionBudgetJournalV2 | undefined;
    let reconciledV3: CompanionBudgetJournalV3 | undefined;
    const journalSnapshotHash = serviceBodyHash(current?.usageJournal ?? null);
    let settledEvent: { traceId: string; status: CompanionTurnView['status']; dispatchState: CompanionDispatchState; reason?: string } | undefined;
    if (isCompanionFallbackJournalV3(journal) && this.provider.getUsageProjection) {
      reconciledV3 = await this.reconcileFallbackJournal(journal);
    } else if (journal && isCompanionBudgetJournalV2(journal) && this.provider.getUsageProjection) {
      reconciledV2 = await reconcileCompanionReadJournal(journal as CompanionReadBudgetJournalV2,
        (requestId) => this.provider.getUsageProjection!(requestId), isStructuredNotFound) as CompanionBudgetJournalV2;
    } else if (journal && this.provider.getUsageProjection) {
      try { projection = await this.provider.getUsageProjection(journal.requestId); } catch { /* Central usage remains the authority; display projection may be unavailable. */ }
    }
    await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM ai_runtime_authorities WHERE id = 'ai' FOR UPDATE`;
      await operatorAdmissionLock(tx);
      if (pendingDelegation && this.researchDelegations) {
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('learning-research:admission:v1'), hashtext(${lease.ownerId}))`;
      }
      const turn = await lockCompanionTurn(tx, lease.turnId);
      if (turn.leaseToken !== lease.leaseToken || turn.writerGeneration !== lease.writerGeneration
        || turn.workerSlot !== lease.workerSlot || turn.status !== 'RUNNING') return;
      const input = record(turn.input) ? turn.input : {};
      const correlationId = safeCompanionTraceId(input.traceId ?? parseBudgetJournal(turn.usageJournal)?.correlationId, turn.id);
      const linkedRef = companionCompositionRefV1Schema.safeParse(input.compositionRef);
      let linkedOrigin: LearningCompanionTurn | undefined;
      if (linkedRef.success && linkedRef.data.turnId !== turn.id) {
        try { linkedOrigin = await lockCompanionTurn(tx, linkedRef.data.turnId); } catch { linkedOrigin = undefined; }
      }
      const actualDispatchState = projection?.dispatchCertainty ?? projection?.generateDispatchState ?? dispatchState;
      const persistedJournal = parseBudgetJournal(turn.usageJournal);
      if (isCompanionFallbackJournalV3(persistedJournal)
        ? lease.inferenceFallbackRootRequestId !== persistedJournal.inferenceFallback.backupRootRequestId
        : lease.inferenceFallbackRootRequestId !== undefined) return;
      journal = persistedJournal ?? journal;
      let fallbackActiveDispatchState: CompanionDispatchState | undefined;
      if (isCompanionFallbackJournalV3(journal)) {
        const reconciled = journalSnapshotHash === serviceBodyHash(turn.usageJournal ?? null) && reconciledV3 ? reconciledV3 : journal;
        const priorActive = reconciled.backupRequests.find((request) => request.requestId === reconciled.inferenceFallback.activeRequestId);
        fallbackActiveDispatchState = actualDispatchState === 'SENT' || priorActive?.dispatchCertainty === 'SENT'
          ? 'SENT' : actualDispatchState === 'NOT_SENT' || priorActive?.dispatchCertainty === 'NOT_SENT' ? 'NOT_SENT' : 'UNKNOWN';
        const backupRequests = reconciled.backupRequests.map((request) => request.requestId !== reconciled.inferenceFallback.activeRequestId ? request : {
          ...request, dispatchCertainty: fallbackActiveDispatchState!,
          ...(projection ? { attemptIds: [...new Set([...request.attemptIds, ...projection.attemptIds])].slice(0, 8),
            reservedUsdMicros: BigInt(request.reservedUsdMicros) > BigInt(projection.reservedUsdMicros)
              ? request.reservedUsdMicros : projection.reservedUsdMicros,
            actualUsdMicros: BigInt(request.actualUsdMicros) > BigInt(projection.actualUsdMicros)
              ? request.actualUsdMicros : projection.actualUsdMicros } : {}),
          ...(usage ? { inputTokens: usage.inputTokens, outputTokens: usage.outputTokens } : {}),
        });
        const nextClaim = inferenceFallbackV1Schema.parse({ ...reconciled.inferenceFallback,
          state: status === 'COMPLETED' && fallbackActiveDispatchState === 'SENT' ? 'COMPLETED' : 'FAILED' });
        journal = { ...reconciled, backupRequests, backupTotals: readJournalTotals(backupRequests),
          totals: readJournalTotals([...reconciled.requests, ...backupRequests]), inferenceFallback: nextClaim,
          phase: requestsDispatchState([...reconciled.requests, ...backupRequests]) };
      } else if (isCompanionBudgetJournalV2(journal)) {
        const reconciled = journalSnapshotHash === serviceBodyHash(turn.usageJournal ?? null) && reconciledV2 ? reconciledV2 : journal;
        const activePhase = reconciled.activePhase;
        const priorActive = reconciled.requests.find((request) => request.phase === activePhase);
        const activeState: CompanionDispatchState = actualDispatchState === 'SENT' || priorActive?.dispatchCertainty === 'SENT'
          ? 'SENT' : priorActive?.dispatchCertainty === 'NOT_SENT' ? 'NOT_SENT' : 'UNKNOWN';
        const requests = reconciled.requests.map((request) => request.phase !== activePhase ? request : {
          ...request, dispatchCertainty: activeState,
          ...(projection ? { attemptIds: [...new Set([...request.attemptIds, ...projection.attemptIds])].slice(0, 8),
            reservedUsdMicros: BigInt(request.reservedUsdMicros) > BigInt(projection.reservedUsdMicros) ? request.reservedUsdMicros : projection.reservedUsdMicros,
            actualUsdMicros: BigInt(request.actualUsdMicros) > BigInt(projection.actualUsdMicros) ? request.actualUsdMicros : projection.actualUsdMicros } : {}),
          ...(usage ? { inputTokens: usage.inputTokens, outputTokens: usage.outputTokens } : {}),
        });
        journal = { ...reconciled, phase: journalDispatchState({ ...reconciled, requests }), requests,
          totals: readJournalTotals(requests) };
      } else if (journal) journal = { ...journal, phase: actualDispatchState,
        ...(projection ? { attemptIds: projection.attemptIds.slice(0, 8), reservedUsdMicros: projection.reservedUsdMicros,
          actualUsdMicros: projection.actualUsdMicros } : {}) };
      if (journal && answerProviderMode) journal = { ...journal, providerMode: answerProviderMode };
      const aggregateDispatchState = journal && 'version' in journal ? journal.phase : actualDispatchState;
      const actualStatus = isCompanionFallbackJournalV3(journal)
        ? fallbackActiveDispatchState === 'SENT' ? status
          : fallbackActiveDispatchState === 'NOT_SENT' && status === 'FAILED' ? 'FAILED' : 'UNKNOWN'
        : aggregateDispatchState === 'UNKNOWN' && status !== 'UNKNOWN' ? 'UNKNOWN' : status;
      const clarificationReply = record(input.clarificationReply) ? input.clarificationReply : undefined;
      if (clarificationReply && typeof clarificationReply.questionTurnId === 'string'
        && UUID_PATTERN.test(clarificationReply.questionTurnId)) {
        await tx.$queryRaw`SELECT id FROM learning_companion_turns WHERE id = ${clarificationReply.questionTurnId} FOR UPDATE`;
        const question = await tx.learningCompanionTurn.findFirst({ where: { id: clarificationReply.questionTurnId,
          ownerId: turn.ownerId, conversationId: turn.conversationId, status: 'COMPLETED' } });
        const questionResult = record(question?.result) ? question.result : undefined;
        const card = companionClarificationViewSchema.safeParse(questionResult?.clarification);
        if (question && card.success && card.data.status === 'PROCESSING' && card.data.responseTurnId === turn.id
          && card.data.rootTurnId === clarificationReply.rootTurnId && card.data.questionTurnId === question.id
          && card.data.revision === clarificationReply.revision && card.data.field === clarificationReply.field) {
          const nextStatus = actualStatus === 'COMPLETED' ? 'RESOLVED' : actualStatus === 'UNKNOWN' ? 'UNKNOWN' : 'FAILED';
          await tx.learningCompanionTurn.update({ where: { id: question.id }, data: { revision: { increment: 1 },
            result: operatorJson({ ...questionResult, clarification: { ...card.data, status: nextStatus, responseTurnId: turn.id } }) } });
        }
      }
      let composition = storedComposition(turn.result);
      if (!composition && !this.qualificationBudget && actualStatus === 'COMPLETED'
        && readState?.readView && readState.readView.candidates.length > 0) {
        composition = {
          ...createAgentComposition({
            conversationId: lease.conversationId,
            turnId: lease.turnId,
            conversationRevision: turn.conversationRevision,
          }),
          activeStartedAt: undefined,
        };
      }
      if (composition?.activeStartedAt !== undefined) {
        composition = settleCompositionActiveSegment(composition) ?? agentCompositionV1Schema.parse({ ...composition,
          revision: composition.revision + 1, status: 'PARTIAL', activeStartedAt: undefined,
          budget: { ...composition.budget, activeUsedMs: 120_000 } });
      }
      if (composition && actualStatus !== 'UNKNOWN') {
        if (readState?.readView) {
          composition = agentCompositionV1Schema.parse({ ...composition, revision: composition.revision + 1,
            status: 'WAITING_INPUT', displayedSetFingerprint: displayedCompositionFingerprint(readState.readView),
            steps: composition.steps.map((step) => step.id === 'read' ? { ...step, state: 'COMPLETED',
              observationRefs: readState.observations.map((observation) => observation.callId).slice(-20),
              selectedRefs: (readState.selectedRefs ?? []).slice(0, 2) }
              : step.id === 'choose' ? { ...step, state: 'WAITING_INPUT' } : step) });
        } else {
          composition = agentCompositionV1Schema.parse({ ...composition, revision: composition.revision + 1,
            status: actualStatus === 'COMPLETED' ? 'PARTIAL' : 'FAILED',
            steps: composition.steps.map((step) => step.id === 'read' ? { ...step, state: 'FAILED' } : step) });
        }
      } else if (composition && actualStatus === 'UNKNOWN') {
        composition = agentCompositionV1Schema.parse({ ...composition, revision: composition.revision + 1, status: 'UNKNOWN',
          steps: composition.steps.map((step) => step.id === 'read' ? { ...step, state: 'UNKNOWN' } : step) });
      }
      let linkedComposition: AgentCompositionV1 | undefined;
      if (linkedRef.success && linkedOrigin && linkedOrigin.ownerId === lease.ownerId && linkedOrigin.conversationId === lease.conversationId
        && linkedOrigin.status === 'COMPLETED' && linkedOrigin.payloadExpiresAt > new Date()) {
        const current = storedComposition(linkedOrigin.result);
        const stored = storedAnswerEnvelope(linkedOrigin.result);
        const currentView = stored?.readState?.readView ?? stored?.readView;
        if (current && current.revision === linkedRef.data.revision && current.status === 'WAITING_INPUT'
          && !current.selection && current.id === linkedOrigin.id && currentView
          && current.displayedSetFingerprint === displayedCompositionFingerprint(currentView)) {
          const settledSegment = current.activeStartedAt === undefined ? current : settleCompositionActiveSegment(current);
          const exhausted = settledSegment === undefined || current.activeStartedAt !== undefined
            && settledSegment.budget.activeUsedMs >= 120_000;
          const settled = settledSegment ?? agentCompositionV1Schema.parse({ ...current,
            budget: { ...current.budget, activeUsedMs: 120_000 }, activeStartedAt: undefined });
          const freshReadView = readState?.readView;
          const displayStillMatches = !freshReadView || current.displayedSetFingerprint === displayedCompositionFingerprint(freshReadView);
          const nextStatus = actualStatus === 'UNKNOWN' ? 'UNKNOWN'
            : !displayStillMatches || exhausted ? 'PARTIAL' : 'WAITING_INPUT';
          linkedComposition = agentCompositionV1Schema.parse({ ...settled, revision: current.revision + 1,
            activeStartedAt: undefined, status: nextStatus,
            ...(freshReadView && displayStillMatches ? { displayedSetFingerprint: displayedCompositionFingerprint(freshReadView) } : {}),
            steps: settled.steps.map((step) => step.id === 'read' ? { ...step,
              state: actualStatus === 'UNKNOWN' ? 'UNKNOWN' : nextStatus === 'WAITING_INPUT' ? 'COMPLETED' : 'FAILED',
              ...(freshReadView && displayStillMatches ? { observationRefs: (readState?.observations ?? []).map((item) => item.callId).slice(-20),
                selectedRefs: (readState?.selectedRefs ?? []).slice(0, 2) } : {}) }
              : step.id === 'choose' ? { ...step, state: nextStatus === 'WAITING_INPUT' ? 'WAITING_INPUT' : 'FAILED' } : step) });
          const changedOrigin = await tx.learningCompanionTurn.updateMany({ where: { id: linkedOrigin.id, ownerId: lease.ownerId,
            conversationId: lease.conversationId, status: 'COMPLETED', revision: linkedOrigin.revision }, data: {
            result: operatorJson({ ...(record(linkedOrigin.result) ? linkedOrigin.result : {}), composition: linkedComposition }),
            revision: { increment: 1 },
          } });
          if (changedOrigin.count) {
            await tx.learningCompanionConversation.update({ where: { id: lease.conversationId }, data: { revision: { increment: 1 } } });
          } else linkedComposition = undefined;
        }
      }
      const recoverableReadFailure = actualStatus === 'FAILED'
        && ['PROVIDER_RESPONSE_INVALID', 'SOURCE_UNAVAILABLE', 'QUOTA_EXCEEDED', 'UNAVAILABLE', 'PROVIDER_TIMEOUT'].includes(reason ?? '')
        && checkpointContainsSuccessfulRead(turn.result);
      const preserveReadCheckpoint = actualStatus === 'UNKNOWN' || recoverableReadFailure;
      const readCheckpoint = preserveReadCheckpoint && turn.payloadExpiresAt > new Date()
        ? storedReadCheckpoint(turn.result) : undefined;
      let researchDelegationRef: { delegationId: string } | undefined;
      if (pendingDelegation && this.researchDelegations && actualStatus === 'COMPLETED') {
        const proposed = await this.researchDelegations.propose(
          tx,
          pendingDelegation.origin,
          pendingDelegation.decision,
          pendingDelegation.packet,
          { disclosure: pendingDelegation.disclosure },
        );
        researchDelegationRef = { delegationId: proposed.id };
      }
      const persistedResult = isCompanionFallbackJournalV3(journal) && actualStatus !== 'UNKNOWN'
        ? practice ? operatorJson({ payloadVersion: 2, practice, reveals: {}, receipts: [], truncated })
          : answer && knowledgeBundle ? operatorJson({ answer, knowledgeBundle, truncated,
            ...(answerProviderMode ? { answerOrigin: answerProviderMode } : {}),
            ...(readState?.readView ? { readView: readState.readView } : {}), ...(readState ? { readState } : {}),
            ...(readState?.modelNarrative ? { modelNarrative: readState.modelNarrative } : {}),
            ...(contextSummary ? { contextSummary } : {}), ...(answerPurpose ? { answerPurpose } : {}),
            ...(actualStatus === 'COMPLETED' && clarification ? { clarification } : {}),
            ...(pendingIntent ? { pendingIntent } : {}), ...(composition ? { composition } : {}),
            ...(researchUse?.length ? { researchUse } : {}),
            ...(researchDelegationRef ? { researchDelegationRef } : {}) })
            : composition ? operatorJson({ composition }) : Prisma.DbNull
        : preserveReadCheckpoint
        ? (readCheckpoint ? operatorJson({ readCheckpoint }) : Prisma.DbNull)
        : practice ? operatorJson({ payloadVersion: 2, practice, reveals: {}, receipts: [], truncated })
          : answer && knowledgeBundle ? operatorJson({ answer, knowledgeBundle, truncated,
            ...(answerProviderMode ? { answerOrigin: answerProviderMode } : {}),
            ...(readState?.readView ? { readView: readState.readView } : {}), ...(readState ? { readState } : {}),
            ...(readState?.modelNarrative ? { modelNarrative: readState.modelNarrative } : {}),
            ...(contextSummary ? { contextSummary } : {}), ...(answerPurpose ? { answerPurpose } : {}),
             ...(actualStatus === 'COMPLETED' && clarification ? { clarification } : {}),
            ...(pendingIntent ? { pendingIntent } : {}), ...(composition ? { composition } : {}),
            ...(researchUse?.length ? { researchUse } : {}),
            ...(researchDelegationRef ? { researchDelegationRef } : {}) })
            : composition ? operatorJson({ composition }) : Prisma.DbNull;
      const updated = await tx.learningCompanionTurn.updateMany({ where: { id: turn.id, writerGeneration: lease.writerGeneration,
        leaseToken: lease.leaseToken, workerSlot: lease.workerSlot, status: 'RUNNING' }, data: {
        status: actualStatus, revision: { increment: 1 }, dispatchState: aggregateDispatchState,
        ...(actualStatus === 'UNKNOWN' ? { reason: 'UNKNOWN_OUTCOME' } : reason ? { reason } : { reason: null }),
        result: persistedResult,
        ...(linkedComposition && actualStatus !== 'UNKNOWN' ? { input: operatorJson({ ...input,
          compositionRef: { turnId: linkedComposition.id, revision: linkedComposition.revision } }) } : {}),
        ...(actualStatus === 'UNKNOWN' && !isCompanionFallbackJournalV3(journal) ? { input: Prisma.DbNull, cancelReceipt: Prisma.DbNull } : {}),
        ...(journal ? { usageJournal: operatorJson(journal) } : {}),
        workerSlot: null, leaseUntil: null, leaseToken: { increment: 1 },
      } });
      if (!updated.count) throw operatorError('STALE_TASK');
      if (actualStatus === 'COMPLETED' && memoryCandidates?.length && typeof input.text === 'string') {
        const sourceConversation = await tx.learningCompanionConversation.findFirst({
          where: { id: turn.conversationId, ownerId: turn.ownerId, status: 'ACTIVE', payloadExpiresAt: { gt: new Date() } },
          select: { id: true } });
        if (sourceConversation) await persistConversationMemory(tx, { ...turn, status: 'COMPLETED',
          revision: turn.revision + 1, inputText: input.text }, memoryCandidates);
      }
      settledEvent = { traceId: correlationId, status: actualStatus, dispatchState: aggregateDispatchState,
        ...(actualStatus === 'UNKNOWN' ? { reason: 'UNKNOWN_OUTCOME' } : reason ? { reason } : {}) };
    }, { timeout: 15_000 });
    if (settledEvent) console.info('[CompanionService] Turn settled', { code: 'TURN_SETTLED', turnId: lease.turnId,
      ...settledEvent });
  }
}
