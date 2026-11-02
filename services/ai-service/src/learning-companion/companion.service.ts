import { operatorActorAllowed } from '../learning-operator/operator-task.service.js';
import { z } from 'zod';
import { parseStoredCompanionPractice, projectCompanionPractice, type CompanionPracticeGenerationResult, type CompanionPracticeResult, type PracticeReveals } from './companion-practice.js';
import { revealCompanionPracticeRequestSchema, type RevealCompanionPracticeRequest, companionProviderDispositionSchema } from '@lms/types';
import type { CompanionActionDecision, CompanionActionOptions, CompanionContextRef, CompanionContextResolution, CompanionContextSnapshot, CompanionKnowledgePassage, ResolvedCompanionContext, RoadmapCatalogSnapshot, OwnerAdmission } from '@lms/types';
type CompanionProviderDisposition = z.infer<typeof companionProviderDispositionSchema>;
import type { RemoteCompanionContextResolver } from './remote-companion-context.js';
import { getPublicRoadmapCatalog } from './course-roadmap.source.js';
import { randomUUID } from 'node:crypto';
import type { Readable } from 'node:stream';
import { CompanionAttachmentClient } from './companion-attachment.client.js';
import { companionAttachmentViewSchema, initCompanionAttachmentRequestSchema, type CompanionAttachmentView, type InitCompanionAttachmentRequest } from '@lms/types';
import type { OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import type { InternalCompanionAttachmentView } from './companion-attachment.client.js';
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
  companionDraftAnswerSchema,
  companionRoadmapActionAcceptedSchema,
  companionTurnAcceptedSchema,
  companionTurnStatusSchema,
  companionTurnViewSchema,
  createCompanionConversationRequestSchema,
  createCompanionRoadmapActionRequestSchema,
  recoverCompanionRoadmapActionRequestSchema,
  createCompanionTurnRequestSchema,
} from '@lms/types';
import type {
  CancelCompanionTurnRequest,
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
  CreateCompanionConversationRequest,
  CreateCompanionRoadmapActionRequest,
  RecoverCompanionRoadmapActionRequest,
  CreateCompanionTurnRequest,
} from '@lms/types';
import { Prisma } from '../generated/prisma/index.js';
import type { LearningCompanionConversation, LearningCompanionTurn, Prisma as PrismaTypes } from '../generated/prisma/index.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { operatorAdmissionLock, lockCompanionTurn, operatorError, operatorJson, maskOperatorGoal, operatorRequestHash, OperatorTaskService, type TaskActor } from '../learning-operator/operator-task.service.js';
import { deriveAgentTaskId, serviceBodyHash } from '@lms/nestjs-common';
import { ownerAdmissionSchema } from '@lms/types';
import { deriveCompanionCapabilityRequestId } from './ai-companion.provider.js';
import { contextRefKey, type CompanionContextCitation } from './companion-grounding.js';

const personalFingerprint = serviceBodyHash;

type CompanionBudgetJournal = { requestId: string; phase: 'SENT' | 'NOT_SENT' | 'UNKNOWN';
  attemptIds?: string[]; reservedUsdMicros?: string; actualUsdMicros?: string; providerMode?: string };
type OperatorUsage = { inputTokens: number; outputTokens: number };

const TURN_PAYLOAD_STATUSES = ['QUEUED', 'RUNNING'] as const;
const OPERATOR_EXECUTING_STATUSES = ['QUEUED', 'RUNNING', 'APPLY_QUEUED', 'VERIFYING'] as const;
const DEFAULT_PAGE_SIZE = 20;
const MAX_PAGE_SIZE = 50;
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/iu;
const SOURCE_UNAVAILABLE_ANSWER: CompanionAnswer = companionAnswerSchema.parse({
  blocks: [{ text: 'Không thể xác minh nguồn NexEdu trước đó. Vui lòng hỏi lại.', evidence: 'GENERAL', citationRefs: [] }],
  supportingSources: [], relatedResources: [], groundingStatus: 'SOURCE_UNAVAILABLE',
});

export type CompanionRuntimeConfig = {
  enabled: boolean;
  mode: 'OFF' | 'SCRIPTED' | 'GEMINI';
  reason: CompanionCapabilities['reason'];
  policyVersion: string;
  profileVersion: string | null;
  termsVersion: string | null;
  allowedActors: readonly string[];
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
  assertAvailableForNewWork(capability: 'companion-text' | 'operator-decision'): Promise<void>;
  generateCompanionAnswer(input: CompanionGenerationInput, signal: AbortSignal, imagePart?: { mimeType: string; dataBase64: string },
    context?: { actorId: string; conversationId: string; turnId: string; requestId: string; turnRevision: number }): Promise<CompanionGenerationResult>;
  getUsageProjection?(requestId: string): Promise<{ attemptIds: string[]; reservedUsdMicros: string; actualUsdMicros: string;
    generateDispatchState: 'NOT_SENT' | 'SENT' | 'UNKNOWN' }>;
}

export interface CompanionKnowledgeSource {
  lookupCompanionRoadmaps?(query: string, signal: AbortSignal): Promise<CompanionRelatedLearningCard[]>;
  retrieveCompanionKnowledge(query: string, signal: AbortSignal, options?: { relatedQuery?: string }): Promise<CompanionKnowledgeBundle>;
  projectCompanionAnswer(draft: CompanionGenerationResult['answer'], bundle: CompanionKnowledgeBundle, signal: AbortSignal,
    contextCitations?: CompanionContextCitation[]): Promise<CompanionAnswer>;
}

export type CompanionLease = { turnId: string; conversationId: string; ownerId: string; leaseToken: number; workerSlot: number; writerGeneration: number };
export type PreparedCompanionActionAdmission = {
  actorId: string;
  conversationId: string;
  turnId: string;
  requestId: string;
  taskId: string;
  taskRequestHash: string;
  consent: { termsVersion: string; profileVersion: string; accepted: true };
};

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function validRole(actor: TaskActor) {
  if (!['learner', 'student'].includes(actor.userRole.toLowerCase())) throw operatorError('OUTSIDE_SCOPE', 403);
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
  const query = normalizeCompanionQuery(value);
  if (/^(?:(?:please|hay|vui\s+long)\s+)?(?:tao|create|make|build)\b[\s\S]*\b(?:roadmaps?|lo\s+trinh)\b/u.test(query)) return false;
  if (/\b(?:my\s+(?:personal\s+)?roadmaps?|roadmaps?(?:\s+ca\s+nhan)?\s+cua\s+toi|lo\s+trinh(?:\s+ca\s+nhan)?\s+cua\s+toi|cua\s+minh)\b/u.test(query)) return false;
  const target = /\b(?:roadmaps?|lo\s+trinh|skills?|ky\s+nang)\b/u.test(query);
  if (!target || /^(?:(?:can|could|would)\s+you\s+)?(?:show\s+me\s+how|explain|describe|define|tell\s+me\s+how|how\s+(?:to|do|can|does)|giai\s+thich|mo\s+ta|dinh\s+nghia|chi\s+(?:toi|em|ban)\s+cach|cho\s+(?:toi|em|ban)\s+biet\s+cach|huong\s+dan(?:\s+cach)?)\b/u.test(query)
    || /\b(?:dont|don\s+t|do\s+not|never|stop|avoid|dung|khong)\s+(?:please\s+)?(?:find|search|show|list|look|browse|tim|xem)\b/u.test(query)) return false;
  return /\b(?:find|search|show|list|look\s+for|browse|tim|xem)\b/u.test(query)
    || /\b(?:is\s+there|are\s+there|do\s+you\s+have|does\s+.+?\s+have)\b/u.test(query)
    || /\bco\b[\s\S]*\b(?:roadmaps?|lo\s+trinh|skills?|ky\s+nang)\b[\s\S]*\bkhong\b/u.test(query);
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
    || envelope.answer.blocks.some((block) => block.evidence !== 'GENERAL' || block.citationRefs.length > 0)) return undefined;
  return answerText(envelope.answer);
}

function isAmbiguousFollowUp(value: string): boolean {
  const query = normalizeCompanionQuery(value).replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  return /^(?:(?:and\s+)?(?:what|how)\s+about\s+(?:that|it|this|those|them)|(?:why|how)\s+(?:is|does|do)\s+(?:that|it|this)|(?:con\s+)?(?:no|cai\s+do|dieu\s+do|phan\s+nay|vay|the)|(?:vi\s+sao|tai\s+sao)\s+(?:no|cai\s+do|dieu\s+do))$/u.test(query)
    || /^vay\s+[\p{L}\p{N} ]{1,100}\s+(?:thi\s+)?sao$/iu.test(query)
    || /^(?:(?:cho\s+)?(?:them\s+)?(?:mot\s+)?(?:vi\s+du|examples?)|(?:give|show|provide)\s+(?:me\s+)?(?:more|another|one\s+more)\s+(?:vi\s+du|examples?)|(?:more|another|additional)\s+(?:examples?|detail|details))$/iu.test(query);
}

function isEligibleTopicHistoryTurn(turn: LearningCompanionTurn): boolean {
  if (!record(turn.input) || record(turn.result) && (turn.result.lineage || turn.result.contextSnapshot || turn.result.contextSummary)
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

function storedAnswerEnvelope(value: unknown): { answer: CompanionDraftAnswer; knowledgeBundle: CompanionKnowledgeBundle; truncated: boolean } | undefined {
  if (!record(value)) return undefined;
  const answer = companionDraftAnswerSchema.safeParse(value.answer);
  const knowledgeBundle = companionKnowledgeBundleSchema.safeParse(value.knowledgeBundle);
  return answer.success && knowledgeBundle.success
    ? { answer: answer.data, knowledgeBundle: knowledgeBundle.data, truncated: value.truncated === true } : undefined;
}

function isCloneActionResult(value: unknown): boolean {
  if (!record(value)) return false;
  const pending = companionPendingIntentSchema.safeParse(value.pendingIntent);
  if (pending.success && pending.data.operation === 'CLONE') return true;
  const stored = storedAnswerEnvelope(value);
  const decision = stored && companionActionDecisionSchema.safeParse(stored.answer.actionDecision);
  return Boolean(decision?.success && normalizeActionDecision(decision.data).kind === 'PREPARE_CLONE');
}

function parseBudgetJournal(value: unknown): CompanionBudgetJournal | undefined {
  if (!record(value) || typeof value.requestId !== 'string' || !UUID_PATTERN.test(value.requestId)
    || typeof value.phase !== 'string' || !['SENT', 'NOT_SENT', 'UNKNOWN'].includes(value.phase)) return undefined;
  return value as CompanionBudgetJournal;
}

function providerUsage(value: unknown): OperatorUsage | undefined {
  if (!record(value) || !Number.isSafeInteger(value.inputTokens) || Number(value.inputTokens) < 0
    || Number(value.inputTokens) > COMPANION_BOUNDS.inputTokens
    || !Number.isSafeInteger(value.outputTokens) || Number(value.outputTokens) < 0
    || Number(value.outputTokens) > COMPANION_BOUNDS.answerTokens) return undefined;
  return { inputTokens: Number(value.inputTokens), outputTokens: Number(value.outputTokens) };
}

function providerFailure(error: unknown): { definitelyNotSent: boolean; usage?: OperatorUsage } {
  if (!record(error)) return { definitelyNotSent: false };
  return { definitelyNotSent: error.notDispatched === true, usage: providerUsage(error.usage) };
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
  private cleanupTimer?: ReturnType<typeof setInterval>;
  private ticking = false;
  private stopping = false;
  private readonly aborts = new Map<string, AbortController>();

  private readonly catalog: (signal?: AbortSignal) => Promise<RoadmapCatalogSnapshot>;

  constructor(readonly prisma: PrismaService, readonly config: CompanionRuntimeConfig,
    readonly provider: CompanionAnswerGenerator, readonly grounding: CompanionKnowledgeSource,
    readonly assertActive: (actor: TaskActor) => Promise<void> = async () => {},
    readonly operatorTasks?: OperatorTaskService, readonly contexts?: RemoteCompanionContextResolver,
    catalog: (signal?: AbortSignal) => Promise<RoadmapCatalogSnapshot> = getPublicRoadmapCatalog,
    readonly attachments = new CompanionAttachmentClient()) {
    this.catalog = catalog;
  }

  private async currentContextCitations(actor: TaskActor, refs: CompanionContextRef[], bundle: CompanionKnowledgeBundle,
    signal: AbortSignal, baseline?: CompanionContextResolution): Promise<CompanionContextCitation[]> {
    const targets = bundle.passages.flatMap((passage) => passage.target.kind === 'CONTEXT' ? [passage.target] : []);
    if (!targets.length) return [];
    if (!this.contexts) throw operatorError('SOURCE_UNAVAILABLE', 503);
    const resolution = await this.contexts.resolveCompanionContexts(actor, refs, signal);
    if (resolution.rejected.length || resolution.contexts.length !== refs.length) throw operatorError('SOURCE_UNAVAILABLE', 503);
    if (baseline && JSON.stringify(resolution.contexts) !== JSON.stringify(baseline.contexts)) throw operatorError('SOURCE_UNAVAILABLE', 503);
    const citedRefs = new Set(targets.map((target) => contextRefKey(target.ref)));
    const citedContexts = resolution.contexts.filter((context) => citedRefs.has(contextRefKey(context.ref)));
    if (citedContexts.length !== citedRefs.size || citedContexts.some((context) => context.providerDisposition !== 'ELIGIBLE')) {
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
        const detail = await this.contexts.getUserRoadmapDetail(actor, ref.id, signal);
        if (detail.id !== ref.id || detail.status !== 'ACTIVE' || detail.title !== context.title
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
    const [ownerResult, catalog] = await Promise.all([
      this.contexts.queryUserRoadmaps(actor, signal), this.catalog(signal),
    ]);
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

    if (isDissentQuery(text)) {
      const isReadRequest = /\b(?:danh\s+sach|xem|show|list)\b[\s\S]{0,40}\b(?:my\s+roadmap|roadmap\s+cua\s+toi|lo\s+trinh\s+cua\s+toi|lo\s+trinh\s+ca\s+nhan)\b/ui.test(text);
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

    return undefined;
  }

  private async assertProviderCapacity(capability: 'companion-text' | 'operator-decision'): Promise<void> {
    try { await this.provider.assertAvailableForNewWork(capability); }
    catch (error) {
      if (record(error) && (error.code === 'QUOTA_EXCEEDED' || error.httpStatus === 429)) throw operatorError('QUOTA_EXCEEDED', 429);
      throw operatorError('UNAVAILABLE', 503);
    }
  }

  private requiresCompanionCapacity(actor: TaskActor, request: CreateCompanionTurnRequest): boolean {
    if (request.mode === 'PRACTICE') return false;
    const text = request.text;
    const hasImages = Boolean(request.imageRefs?.length);
    const isReadMyRoadmapsRequest = /\b(?:danh\s+sach|xem|show|list|read)\b[\s\S]{0,40}\b(?:my\s+roadmap|roadmap\s+cua\s+toi|lo\s+trinh\s+cua\s+toi|lo\s+trinh\s+ca\s+nhan)\b/ui.test(text);
    if (!hasImages && isReadMyRoadmapsRequest) return false;
    const isActionCandidate = (isAppendRequestCandidate(text) || isCloneRequestCandidate(text) || isAmbiguousActionRequest(text))
      && !isAssentQuery(text) && !isDissentQuery(text) && !isUnsupportedCandidate(text);
    if (!hasImages && !request.contextRefs?.length && !isActionCandidate && isCatalogDiscoveryQuery(text)) return false;
    if (!hasImages && this.resolveCompanionIntent({ text, actor, contextRefs: request.contextRefs, turnId: request.requestId })) return false;
    return true;
  }

  private async executeReadMyRoadmaps(actor: TaskActor, text: string, lease: CompanionLease, signal: AbortSignal,
    dispatchState: 'NOT_SENT' | 'SENT' = 'NOT_SENT', usage?: OperatorUsage, priorIntent?: CompanionPendingIntent): Promise<void> {
    let ownerResult: { roadmaps: Array<{ id: string; title: string; status: 'ACTIVE' | 'ARCHIVED'; revision: number; itemCount: number; updatedAt: string }> };
    try {
      if (!this.contexts) throw operatorError('SOURCE_UNAVAILABLE', 503);
      const response = await this.contexts.queryUserRoadmaps(actor, signal);
      ownerResult = z.object({ roadmaps: z.array(z.object({
        id: z.string().uuid(), title: z.string().min(1).max(200), status: z.enum(['ACTIVE', 'ARCHIVED']),
        revision: z.number().int().positive(), itemCount: z.number().int().min(0), updatedAt: z.string().datetime({ offset: true }),
      }).strict()).max(50) }).strict().parse(response);
    } catch {
      if (signal.aborted) throw signal.reason;
      await this.finish(lease, 'FAILED', 'SOURCE_UNAVAILABLE', dispatchState, undefined, usage);
      return;
    }
    const activeRoadmaps = ownerResult.roadmaps.filter((r) => r.status === 'ACTIVE');
    const includeArchived = /\b(?:da\s+luu\s+tru|archived|tat\s+ca|all)\b/ui.test(text);
    const displayedRoadmaps = includeArchived ? ownerResult.roadmaps : activeRoadmaps;
    const responseText = displayedRoadmaps.length
      ? `Dưới đây là các lộ trình cá nhân${includeArchived ? '' : ' đang học'} của bạn:\n${displayedRoadmaps.map((roadmap) =>
        `- **${roadmap.title}** · ${roadmap.status === 'ACTIVE' ? 'Đang học' : 'Đã lưu trữ'} · ${roadmap.itemCount} mục học · phiên bản ${roadmap.revision}`,
      ).join('\n')}`
      : 'Hiện tại bạn chưa có lộ trình cá nhân nào đang hoạt động trong My Roadmap.';
    const answer = companionDraftAnswerSchema.parse({ groundingStatus: 'GENERAL', actionDecision: { kind: 'READ_MY_ROADMAPS' },
      blocks: [{ text: responseText, evidence: 'GENERAL', citationRefs: [] }] });
    const emptyBundle = companionKnowledgeBundleSchema.parse({ query: text, passages: [], relatedResources: [], retrievalReason: 'NO_MATCH' });
    try { await this.projectStoredAnswer({ answer, knowledgeBundle: emptyBundle }, signal); }
    catch {
      await this.finish(lease, 'FAILED', 'SOURCE_UNAVAILABLE', dispatchState, undefined, usage);
      return;
    }
    await this.finish(lease, 'COMPLETED', undefined, dispatchState, answer, usage, emptyBundle,
      false, undefined, undefined, 'PERSONAL_ROADMAP_READ', priorIntent ? { ...priorIntent, status: 'TERMINAL_CANCELLED' } : undefined);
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
    void this.cleanupExpired().catch(() => {
      console.warn('[CompanionService] Startup cleanup failed', { code: 'CLEANUP_FAILED' });
    });
    this.cleanupTimer = setInterval(() => {
      void this.cleanupExpired().catch(() => {
        console.warn('[CompanionService] Periodic cleanup failed', { code: 'CLEANUP_FAILED' });
      });
    }, 900_000);
    this.cleanupTimer.unref();
    if (this.config.enabled) {
      this.timer = setInterval(() => {
        void this.tick().catch(() => {
          console.warn('[CompanionService] Worker tick failed', { code: 'WORKER_TICK_FAILED' });
        });
      }, 1000);
      this.timer.unref();
    }
  }

  onModuleDestroy() {
    this.stopping = true;
    clearInterval(this.timer);
    clearInterval(this.cleanupTimer);
    for (const abort of this.aborts.values()) abort.abort();
  }

  abort(turnId: string) { this.aborts.get(turnId)?.abort(); }

  private assertAdmission(actor: TaskActor) {
    validRole(actor);
    if (!this.config.enabled || this.config.mode === 'OFF' || !(this.config.mode === 'GEMINI' || this.config.allowedActors.includes(actor.userId))) throw operatorError('UNAVAILABLE', 503);
  }

  capabilities(actor: TaskActor): CompanionCapabilities {
    validRole(actor);
    const allowed = this.config.enabled && (this.config.mode === 'GEMINI' || this.config.allowedActors.includes(actor.userId));
    const enabled = Boolean(allowed && this.config.mode !== 'OFF');
    const actionsEnabled = Boolean(enabled && this.operatorTasks?.policy.enabled);
    const imagesEnabled = Boolean(enabled && this.config.imagePolicy?.enabled);
    return companionCapabilitiesSchema.parse({
      enabled, mode: enabled ? 'READ_ONLY' : 'OFF', developmentPreview: enabled && this.config.mode === 'SCRIPTED',
      reason: enabled ? 'READY' : allowed ? this.config.reason : this.config.enabled ? 'POLICY_NOT_APPROVED' : this.config.reason,
      termsVersion: enabled ? this.config.termsVersion : null,
      profileVersion: enabled ? this.config.profileVersion : null,
      features: { history: enabled, actions: actionsEnabled, context: enabled && !!this.contexts, practice: enabled && this.config.mode === 'SCRIPTED', images: imagesEnabled, memory: false },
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
    const requestHash = personalFingerprint({ actorId: actor.userId, request });
    return this.prisma.$transaction(async (tx) => {
      await operatorAdmissionLock(tx);
      const prior = await tx.learningCompanionConversation.findUnique({ where: { ownerId_requestId: { ownerId: actor.userId, requestId: request.requestId } } });
      if (prior) {
        if (prior.requestHash !== requestHash) throw operatorError('REQUEST_MISMATCH');
        return companionConversationCreatedSchema.parse({ conversationId: prior.id, revision: prior.revision });
      }
      this.assertAdmission(actor);
      await this.activeGeneration(tx);
      if (request.consent.termsVersion !== this.config.termsVersion || request.consent.profileVersion !== this.config.profileVersion) throw operatorError('CONSENT_STALE');
      const now = new Date();
      const conversation = await tx.learningCompanionConversation.create({ data: {
        id: randomUUID(), ownerId: actor.userId, requestId: request.requestId, requestHash,
        revision: 1, nextSequence: 1, status: 'ACTIVE', termsVersion: request.consent.termsVersion,
        profileVersion: request.consent.profileVersion, payloadExpiresAt: new Date(now.getTime() + this.config.payloadRetentionMs),
        metadataExpiresAt: new Date(now.getTime() + Math.min(this.config.metadataRetentionMs, COMPANION_BOUNDS.metadataRetentionDays * 86_400_000)),
      } });
      return companionConversationCreatedSchema.parse({ conversationId: conversation.id, revision: conversation.revision });
    }, { timeout: 15_000 });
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
    contextRefs?: CompanionContextRef[], contextCitations?: CompanionContextCitation[]): Promise<CompanionAnswer> {
    const envelope = storedAnswerEnvelope(value);
    if (!envelope) return SOURCE_UNAVAILABLE_ANSWER;
    let currentCitations: CompanionContextCitation[] = contextCitations ?? [];
    if (!contextCitations && actor && contextRefs && contextRefs.length > 0) {
      try {
        currentCitations = await this.currentContextCitations(actor, contextRefs, envelope.knowledgeBundle, signal);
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
          text: block.evidence === 'GROUNDED' ? 'Không thể xác minh nguồn NexEdu vì nội dung đã thay đổi.' : block.text,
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

  private async turnView(turn: LearningCompanionTurn, conversationStatus: string, signal: AbortSignal, now = new Date()): Promise<CompanionTurnView> {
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
    const isHandoff = inputObj?.kind === 'ACTION_HANDOFF';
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
      if (policy.enabled && operatorActorAllowed(policy, turn.ownerId)) {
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
    const inputText = payloadAvailable && isHandoff && typeof inputObj?.goal === 'string'
      ? maskOperatorGoal(inputObj.goal).slice(0, COMPANION_BOUNDS.textChars)
      : payloadAvailable ? jsonText(turn.input) : undefined;
    const storedResult = !isHandoff && payloadAvailable && status === 'COMPLETED' ? storedAnswerEnvelope(turn.result) : undefined;
    const storedActionDecision = storedResult?.answer.actionDecision;
    const turnActor: TaskActor = { userId: turn.ownerId, userRole: 'learner', traceId: `turn-${turn.id}` };
    const turnContextRefs = Array.isArray(inputObj?.contextRefs) ? inputObj.contextRefs as CompanionContextRef[] : undefined;
    const projectedAnswer = !isHandoff && !isPractice && payloadAvailable && status === 'COMPLETED'
      ? await this.projectStoredAnswer(turn.result, signal, turnActor, turnContextRefs) : undefined;
    const answer = projectedAnswer && storedActionDecision
      ? companionAnswerSchema.parse({ ...projectedAnswer, actionDecision: storedActionDecision }) : projectedAnswer;
    let practice;
    if (isPractice && payloadAvailable && status === 'COMPLETED' && record(turn.result)) {
      try { practice = projectCompanionPractice(parseStoredCompanionPractice(turn.result.practice),
        z.record(z.enum(['HINT', 'EXPLANATION'])).parse(turn.result.reveals ?? {})); } catch { /* Invalid stored payload is withheld. */ }
    }
    const usageJournal = record(turn.usageJournal) ? turn.usageJournal : undefined;
    const answerOrigin = storedResult && usageJournal?.providerMode === 'GEMINI' ? 'GEMINI'
      : storedResult ? 'SCRIPTED' : undefined;
    const answerPurpose = storedResult && record(turn.result) && turn.result.answerPurpose === 'CATALOG_LOOKUP'
      ? 'CATALOG_LOOKUP' as const : undefined;
    const contextSummary = record(turn.result) && Array.isArray(turn.result.contextSummary)
      ? (turn.result.contextSummary as CompanionTurnView['contextSummary'])
      : undefined;
    const imageRefs = imageView && imageInputRefs?.length === 1 && record(imageInputRefs[0])
      ? [{ attachmentId: String(imageInputRefs[0].attachmentId), mimeType: imageView.mimeType, size: imageView.size }]
      : undefined;
    return companionTurnViewSchema.parse({
      turnId: turn.id, sequence: turn.sequence, status, revision: turn.revision, createdAt: turn.acceptedAt.toISOString(),
      ...(inputText ? { inputText: maskOperatorGoal(inputText).slice(0, COMPANION_BOUNDS.textChars) } : {}),
      ...(answer ? { result: answer } : {}),
      ...(storedActionDecision ? { actionDecision: storedActionDecision } : {}),
      ...(isPractice ? {mode: 'PRACTICE'} : {}),
      ...(practice ? {practice, answerOrigin: 'SCRIPTED'} : {}),
      ...(payloadAvailable && status === 'COMPLETED' && (storedAnswerEnvelope(turn.result)?.truncated || isPractice && record(turn.result) && turn.result.truncated === true) ? { truncated: true } : {}),
      ...(answerOrigin ? { answerOrigin } : {}),
      ...(answerPurpose ? { answerPurpose } : {}),
      ...(contextSummary ? { contextSummary } : {}),
      ...(imageUnavailable ? { reason: 'ATTACHMENT_UNAVAILABLE' }
        : typeof turn.reason === 'string' && /^[A-Z0-9_]{1,120}$/u.test(turn.reason) ? { reason: turn.reason } : {}),
      ...(actionRef ? { actionRef } : {}),
      ...(actionRecovery ? { actionRecovery } : {}),
      ...(imageRefs ? { imageRefs } : {})
    });
  }

  private async readTurnView(turn: LearningCompanionTurn, conversationStatus: string): Promise<CompanionTurnView> {
    const budget = timeoutSignal(new AbortController().signal, Math.min(COMPANION_BOUNDS.retrievalTimeoutMs, this.config.retrievalTimeoutMs || COMPANION_BOUNDS.retrievalTimeoutMs));
    try { return await this.turnView(turn, conversationStatus, budget.signal); }
    finally { budget.close(); }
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
    const projectionBudget = timeoutSignal(new AbortController().signal, Math.min(COMPANION_BOUNDS.retrievalTimeoutMs, this.config.retrievalTimeoutMs || COMPANION_BOUNDS.retrievalTimeoutMs));
    let turns: CompanionTurnView[];
    try {
      turns = [];
      for (const turn of page) turns.push(await this.turnView(turn, status, projectionBudget.signal));
    } finally { projectionBudget.close(); }
    return companionConversationViewSchema.parse({ conversationId: conversation.id, revision: conversation.revision, status,
      turns, nextCursor });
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
    await this.expireConversationIfDue(actor, id, new Date());
    const conversation = await this.getOwnedConversation(actor, id);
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
    const request = parsed.data;
    if (request.mode === 'PRACTICE' && this.config.mode !== 'SCRIPTED') {
      throw operatorError('PROVIDER_POLICY_REQUIRED', 403);
    }
    const requestHash = personalFingerprint({ actorId: actor.userId, conversationId, request });
    const existing = await this.prisma.learningCompanionTurn.findUnique({
      where: { ownerId_requestId: { ownerId: actor.userId, requestId: request.requestId } },
    });
    if (existing) {
      if (existing.requestHash !== requestHash) throw operatorError('REQUEST_MISMATCH');
      return companionTurnAcceptedSchema.parse({ conversationId: existing.conversationId, turnId: existing.id, revision: existing.conversationRevision });
    }
    if (request.imageRefs && (!this.config.imagePolicy?.enabled
      || request.imageConsent?.termsVersion !== this.config.imagePolicy.termsVersion
      || request.imageConsent?.profileVersion !== this.config.imagePolicy.profileVersion)) {
      throw operatorError('PROVIDER_POLICY_REQUIRED', 403);
    }
    let imageExpiresAt: Date | undefined;
    let imageMetadata: InternalCompanionAttachmentView | undefined;
    if (request.imageRefs) {
      const attachmentId = request.imageRefs[0]!.attachmentId;
      imageMetadata = await this.attachments.get(actor.userId, conversationId, attachmentId, actor.traceId);
      imageExpiresAt = new Date(imageMetadata.expiresAt);
      if (imageMetadata.status !== 'READY' || !imageMetadata.sha256 || !Number.isFinite(imageExpiresAt.getTime()) || imageExpiresAt <= new Date()) {
        throw operatorError('EXPIRED');
      }
    }
    if (this.requiresCompanionCapacity(actor, request)) await this.assertProviderCapacity('companion-text');
    return this.prisma.$transaction(async (tx) => {
      await operatorAdmissionLock(tx);
      const prior = await tx.learningCompanionTurn.findUnique({ where: { ownerId_requestId: { ownerId: actor.userId, requestId: request.requestId } } });
      if (prior) {
        if (prior.requestHash !== requestHash) throw operatorError('REQUEST_MISMATCH');
        return companionTurnAcceptedSchema.parse({ conversationId: prior.conversationId, turnId: prior.id, revision: prior.conversationRevision });
      }
      this.assertAdmission(actor);
      const writerGeneration = await this.activeGeneration(tx);
      const conversation = await this.lockConversation(tx, conversationId);
      if (conversation.ownerId !== actor.userId) throw operatorError('NOT_FOUND', 404);
      if (conversation.status !== 'ACTIVE' || conversation.payloadExpiresAt <= new Date()) throw operatorError('EXPIRED');
      if (conversation.termsVersion !== this.config.termsVersion || conversation.profileVersion !== this.config.profileVersion) throw operatorError('CONSENT_STALE');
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
        id: randomUUID(), conversationId, ownerId: actor.userId, requestId: request.requestId, requestHash,
        sequence: conversation.nextSequence, conversationRevision: nextRevision, status: 'QUEUED', revision: 1, writerGeneration,
        input: operatorJson({
          text: maskOperatorGoal(request.text),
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
      return companionTurnAcceptedSchema.parse({ conversationId, turnId: turn.id, revision: nextRevision });
    }, { timeout: 15_000 });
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
      if (!task || task.kind !== 'GOAL_TO_SKILLS' || payload?.goal !== maskOperatorGoal(goal)) throw operatorError('RECOVERY_UNAVAILABLE');
      await tx.learningCompanionTurn.update({ where: { id: current.id }, data: {
        input: operatorJson({ kind: 'ACTION_HANDOFF', goal: maskOperatorGoal(goal), actionBinding: {
          phase: 'BOUND', goal: maskOperatorGoal(goal), requestHash, operatorRequestId: requestId, taskId,
          ...(typeof binding.taskRequestHash === 'string' ? { taskRequestHash: binding.taskRequestHash } : {}),
          ...(expectedRevision !== undefined ? { expectedRevision } : {}), ...(operatorConsent ? { operatorConsent } : {}),
          ...(replayHash ? { replayHash } : {}),
        } }),
      } });
    }, { timeout: 15_000 });
  }

  async prepareRoadmapAction(actor: TaskActor, conversationId: string, input: CreateCompanionRoadmapActionRequest): Promise<PreparedCompanionActionAdmission> {
    validRole(actor);
    this.assertAdmission(actor);
    if (!UUID_PATTERN.test(conversationId)) throw operatorError('INVALID_INPUT', 400);
    const parsed = createCompanionRoadmapActionRequestSchema.safeParse(input);
    if (!parsed.success) throw operatorError('INVALID_INPUT', 400);
    const request = parsed.data;

    if (!this.operatorTasks) throw operatorError('UNAVAILABLE', 503);
    const policy = this.operatorTasks.policy;
    if (!policy.enabled || !operatorActorAllowed(policy, actor.userId)) throw operatorError('UNAVAILABLE', 503);

    const expectedTermsVersion = policy.providerEnabled ? policy.provider?.termsVersion : policy.version;
    const expectedProfileVersion = policy.profileVersion;
    if (request.operatorConsent.termsVersion !== expectedTermsVersion || request.operatorConsent.profileVersion !== expectedProfileVersion) {
      throw operatorError('CONSENT_STALE', 409);
    }

    const requestHash = personalFingerprint({ actorId: actor.userId, conversationId, request });
    const taskRequestHash = operatorRequestHash({ requestId: request.requestId, kind: 'GOAL_TO_SKILLS', goal: request.goal,
      consent: request.operatorConsent });
    const preparedRequest = { ...request, goal: maskOperatorGoal(request.goal) };
    const replayHash = personalFingerprint({ actorId: actor.userId, conversationId, request: preparedRequest });

    const existing = await this.prisma.learningCompanionTurn.findUnique({
      where: { ownerId_requestId: { ownerId: actor.userId, requestId: request.requestId } },
    });
    if (existing) {
      if (existing.requestHash !== requestHash) throw operatorError('REQUEST_MISMATCH');
      return this.actionAdmissionDescriptor(actor.userId, conversationId, existing);
    }
    await this.assertProviderCapacity('operator-decision');

    const { turn } = await this.prisma.$transaction(async (tx) => {
      await operatorAdmissionLock(tx);
      const writerGeneration = await this.activeGeneration(tx);
      const prior = await tx.learningCompanionTurn.findUnique({
        where: { ownerId_requestId: { ownerId: actor.userId, requestId: request.requestId } },
      });
      if (prior) {
        if (prior.requestHash !== requestHash) throw operatorError('REQUEST_MISMATCH');
        return { turn: prior };
      }

      const conversation = await this.lockConversation(tx, conversationId);
      if (conversation.ownerId !== actor.userId) throw operatorError('NOT_FOUND', 404);
      if (conversation.status !== 'ACTIVE' || conversation.payloadExpiresAt <= new Date()) throw operatorError('NOT_FOUND', 404);
      if (conversation.termsVersion !== this.config.termsVersion || conversation.profileVersion !== this.config.profileVersion) throw operatorError('CONSENT_STALE');
      if (conversation.revision !== request.expectedRevision) throw operatorError('STALE_TASK');

      const pendingHandoff = await tx.learningCompanionTurn.findFirst({ where: { writerGeneration,
        ownerId: actor.userId, status: 'COMPLETED', payloadExpiresAt: { gt: new Date() },
        input: { path: ['actionBinding', 'phase'], equals: 'PREPARED' },
      }, select: { id: true } });
      if (pendingHandoff) throw operatorError('BUSY', 409);

      const liveTask = await tx.learningOperatorTask.findFirst({
        where: {
          writerGeneration,
          ownerId: actor.userId,
          status: { in: [...OPERATOR_EXECUTING_STATUSES] },
          expiresAt: { gt: new Date() },
        },
      });
      if (liveTask) throw operatorError('BUSY', 409);

      const nextRevision = conversation.revision + 1;
      const createdTurn = await tx.learningCompanionTurn.create({
        data: {
          id: randomUUID(),
          conversationId,
          ownerId: actor.userId,
          requestId: request.requestId,
          requestHash,
          sequence: conversation.nextSequence,
          conversationRevision: nextRevision,
          status: 'COMPLETED',
          revision: 1,
          writerGeneration,
          input: operatorJson({
            kind: 'ACTION_HANDOFF',
            goal: preparedRequest.goal,
            actionBinding: {
              phase: 'PREPARED',
              goal: preparedRequest.goal,
              requestHash,
              taskRequestHash,
              replayHash,
              operatorRequestId: request.requestId,
              expectedRevision: request.expectedRevision,
              operatorConsent: request.operatorConsent,
            },
          }),
          payloadExpiresAt: conversation.payloadExpiresAt,
          metadataExpiresAt: conversation.metadataExpiresAt,
        },
      });

      await tx.learningCompanionConversation.update({
        where: { id: conversationId },
        data: {
          revision: nextRevision,
          nextSequence: { increment: 1 },
        },
      });

      return { turn: createdTurn };
    }, { timeout: 15_000 });

    return this.actionAdmissionDescriptor(actor.userId, conversationId, turn);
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
    return { actorId, conversationId, turnId: turn.id, requestId: binding.operatorRequestId,
      taskId: deriveAgentTaskId(actorId, binding.operatorRequestId), taskRequestHash: binding.taskRequestHash, consent };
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
    const task = await this.operatorTasks.start(actor, { requestId, kind: 'GOAL_TO_SKILLS', goal, consent: descriptor.consent },
      { conversationId, turnId: turn.id, requestHash: String(actionBinding.requestHash) }, admission, descriptor.taskRequestHash);
    if (actionBinding.phase === 'PREPARED') {
      await this.bindPreparedRoadmapAction(actor, conversationId, turn.id, requestId, String(actionBinding.requestHash), goal,
        task.id, Number.isSafeInteger(actionBinding.expectedRevision) ? Number(actionBinding.expectedRevision) : undefined,
        descriptor.consent, typeof actionBinding.replayHash === 'string' ? actionBinding.replayHash : undefined);
    } else if (actionBinding.phase !== 'BOUND' || actionBinding.taskId !== task.id) throw operatorError('REQUEST_MISMATCH');
    return companionRoadmapActionAcceptedSchema.parse({ conversationId, turnId: turn.id, taskId: task.id, revision: turn.conversationRevision });
  }

  async recoverRoadmapAction(actor: TaskActor, conversationId: string, input: RecoverCompanionRoadmapActionRequest): Promise<PreparedCompanionActionAdmission | CompanionRoadmapActionAccepted> {
    validRole(actor);
    if (!UUID_PATTERN.test(conversationId)) throw operatorError('INVALID_INPUT', 400);
    const parsed = recoverCompanionRoadmapActionRequestSchema.safeParse(input);
    if (!parsed.success) throw operatorError('INVALID_INPUT', 400);
    const request = parsed.data;
    if (!this.operatorTasks) throw operatorError('UNAVAILABLE', 503);
    const policy = this.operatorTasks.policy;
    if (!policy.enabled || !operatorActorAllowed(policy, actor.userId)) throw operatorError('UNAVAILABLE', 503);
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
    const exactRecovery = expectedRevision !== undefined && operatorConsent !== undefined;
    if (expectedRevision !== undefined && operatorConsent) {
      if (request.expectedRevision !== expectedRevision || !request.operatorConsent
        || request.operatorConsent.termsVersion !== operatorConsent.termsVersion
        || request.operatorConsent.profileVersion !== operatorConsent.profileVersion) throw operatorError('REQUEST_MISMATCH');
      const replayRequest = { requestId: request.requestId, expectedRevision, goal: binding.goal, operatorConsent };
      const replayHash = personalFingerprint({ actorId: actor.userId, conversationId, request: replayRequest });
      if (replayHash !== binding.replayHash) throw operatorError('RECOVERY_UNAVAILABLE');
      if (binding.phase === 'PREPARED') {
        this.assertAdmission(actor);
        if (turn.conversation.ownerId !== actor.userId || turn.conversation.status !== 'ACTIVE'
          || turn.conversation.payloadExpiresAt <= new Date()) throw operatorError('RECOVERY_UNAVAILABLE');
        if (turn.conversation.termsVersion !== this.config.termsVersion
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
    const taskRequestHash = typeof binding.taskRequestHash === 'string' ? binding.taskRequestHash : binding.goal === maskOperatorGoal(binding.goal)
      ? operatorRequestHash({ requestId: request.requestId, kind: 'GOAL_TO_SKILLS', goal: binding.goal,
        consent: { termsVersion: expectedTermsVersion, profileVersion: policy.profileVersion, accepted: true } }) : undefined;
    if (task.ownerId !== actor.userId || task.requestId !== request.requestId || task.kind !== 'GOAL_TO_SKILLS'
      || payload?.goal !== binding.goal || task.profileVersion !== policy.profileVersion
      || task.consentVersion !== expectedTermsVersion || task.policyVersion !== policy.version
      || task.manifestVersion !== policy.manifestVersion || task.requestHash !== taskRequestHash
      || binding.phase === 'BOUND' && binding.taskId !== task.id) throw operatorError('RECOVERY_UNAVAILABLE');
    if (binding.phase === 'PREPARED') {
      await this.bindPreparedRoadmapAction(actor, conversationId, turn.id, request.requestId, binding.requestHash, binding.goal, task.id);
    }
    return companionRoadmapActionAcceptedSchema.parse({ conversationId, turnId: turn.id, taskId: task.id, revision: turn.conversationRevision });
  }

  async getTurn(actor: TaskActor, conversationId: string, turnId: string): Promise<CompanionTurnView> {
    validRole(actor);
    const row = await this.prisma.learningCompanionTurn.findFirst({ where: { id: turnId, conversationId, ownerId: actor.userId },
      include: { conversation: true } });
    if (!row) throw operatorError('NOT_FOUND', 404);
    return this.readTurnView(row, row.conversation.status);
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
      const practice = parseStoredCompanionPractice(turn.result.practice);
      const reveals = z.record(z.enum(['HINT', 'EXPLANATION'])).parse(turn.result.reveals ?? {}) as PracticeReveals;
      const receipts = z.array(z.object({requestId: z.string().uuid(), hash: z.string().regex(/^[a-f0-9]{64}$/)}).strict()).max(10).parse(turn.result.receipts ?? []);
      const receipt = receipts.find(value => value.requestId === request.requestId);
      if (receipt) {
        if (receipt.hash !== hash) throw operatorError('REQUEST_MISMATCH');
        return {row: turn, revision: conversation.revision};
      }
      if (conversation.revision !== request.expectedRevision) throw operatorError('STALE_TASK');
      if (!practice.questions.some(question => question.id === request.questionId)) throw operatorError('NOT_FOUND', 404);
      const prior = reveals[request.questionId];
      if (prior === 'EXPLANATION' || prior === request.stage) return {row: turn, revision: conversation.revision};
      const updated = await tx.learningCompanionTurn.update({where: {id: turn.id}, data: {
        result: operatorJson({...turn.result, reveals: {...reveals, [request.questionId]: request.stage},
          receipts: [...receipts, {requestId: request.requestId, hash}]}), revision: {increment: 1},
      }});
      const nextRevision = conversation.revision + 1;
      await tx.learningCompanionConversation.update({where: {id: conversation.id}, data: {revision: {increment: 1}}});
      return {row: updated, revision: nextRevision};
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

  private async revokeCloneProposal(actorId: string, turnId: string, requestId: string, traceId: string) {
    if (!this.contexts) throw operatorError('OWNER_UNAVAILABLE', 503);
    let revoke: Awaited<ReturnType<RemoteCompanionContextResolver['owner']['cancelCloneProposalForTurn']>>;
    try {
      revoke = await this.contexts.owner.cancelCloneProposalForTurn(actorId, turnId, requestId, { traceId });
    } catch {
      throw operatorError('OWNER_UNAVAILABLE', 503);
    }
    if (revoke.status === 'CONFIRMED') throw operatorError('STALE_TASK', 409);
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
    if (isCloneActionResult(candidateResult) && !replay) {
      const conversation = await this.getOwnedConversation(actor, conversationId);
      if (conversation.revision !== request.expectedRevision) throw operatorError('STALE_TASK', 409);
      await this.revokeCloneProposal(actor.userId, turnId, request.requestId, actor.traceId);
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
      if (turn.status !== 'COMPLETED' && turn.status !== 'FAILED' && turn.status !== 'CANCELLED' && turn.status !== 'UNKNOWN') {
        if (conversation.revision !== request.expectedRevision) throw operatorError('STALE_TASK');
        const uncertain = turn.status === 'RUNNING' && turn.dispatchState !== 'NOT_SENT';
        const status = uncertain ? 'UNKNOWN' : 'CANCELLED';
        const journal = parseBudgetJournal(turn.usageJournal);
        const updated = await tx.learningCompanionTurn.update({ where: { id: turn.id }, data: {
          status, revision: { increment: 1 }, reason: uncertain ? 'UNKNOWN_OUTCOME' : 'CANCELLED',
          dispatchState: uncertain ? 'UNKNOWN' : turn.dispatchState,
          ...(uncertain && journal ? { usageJournal: operatorJson({ ...journal, phase: 'UNKNOWN' }) } : {}),
          ...(uncertain ? { input: Prisma.DbNull, result: Prisma.DbNull, cancelReceipt: Prisma.DbNull }
            : { cancelReceipt: operatorJson({ requestId: request.requestId, hash }) }),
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
    const { conversation, runningTurns } = await this.prisma.$transaction(async (tx) => {
      await operatorAdmissionLock(tx);
      const current = await this.lockConversation(tx, id);
      if (current.ownerId !== actor.userId) throw operatorError('NOT_FOUND', 404);
      if (current.status === 'DELETED') return { conversation: current, runningTurns: [] as string[] };
      const now = new Date();
      const turns = await tx.learningCompanionTurn.findMany({ where: { conversationId: id, status: { in: [...TURN_PAYLOAD_STATUSES] } } });
      const runningTurns: string[] = [];
      for (const turn of turns) {
        const uncertain = turn.status === 'RUNNING' && turn.dispatchState !== 'NOT_SENT';
        if (turn.status === 'RUNNING') runningTurns.push(turn.id);
        const journal = parseBudgetJournal(turn.usageJournal);
        await tx.learningCompanionTurn.update({ where: { id: turn.id }, data: {
          status: uncertain ? 'UNKNOWN' : 'CANCELLED', revision: { increment: 1 }, reason: uncertain ? 'UNKNOWN_OUTCOME' : 'DELETED',
          dispatchState: uncertain ? 'UNKNOWN' : turn.dispatchState,
          ...(uncertain && journal ? { usageJournal: operatorJson({ ...journal, phase: 'UNKNOWN' }) } : {}),
          input: Prisma.DbNull, result: Prisma.DbNull, workerSlot: null, leaseUntil: null, leaseToken: { increment: 1 },
        } });
      }
      await tx.learningCompanionTurn.updateMany({ where: { conversationId: id }, data: { input: Prisma.DbNull, result: Prisma.DbNull } });
      const updated = await tx.learningCompanionConversation.update({ where: { id }, data: {
        status: 'DELETED', revision: { increment: 1 }, payloadExpiresAt: now,
      } });
      return { conversation: updated, runningTurns };
    }, { timeout: 15_000 });
    for (const turnId of runningTurns) this.abort(turnId);
    const revocation = await this.attachments.revokeConversation(actor.userId, id, actor.traceId).catch(() => undefined);
    const view = await this.conversationView(conversation, actor);
    return companionConversationViewSchema.parse({ ...view,
      attachmentPurgePending: !revocation || revocation.purgePendingCount > 0 });
  }

  private async expireConversation(tx: PrismaTypes.TransactionClient, conversation: LearningCompanionConversation, now: Date, writerGeneration: number) {
    if (conversation.status !== 'ACTIVE' || conversation.payloadExpiresAt > now) return false;
    const turns = await tx.learningCompanionTurn.findMany({ where: { conversationId: conversation.id, writerGeneration, status: { in: [...TURN_PAYLOAD_STATUSES] } } });
    for (const turn of turns) {
      const uncertain = turn.status === 'RUNNING' && turn.dispatchState !== 'NOT_SENT';
      const journal = parseBudgetJournal(turn.usageJournal);
      await tx.learningCompanionTurn.updateMany({ where: { id: turn.id, writerGeneration, leaseToken: turn.leaseToken }, data: {
        status: uncertain ? 'UNKNOWN' : 'CANCELLED', revision: { increment: 1 }, reason: uncertain ? 'UNKNOWN_OUTCOME' : 'EXPIRED',
        dispatchState: uncertain ? 'UNKNOWN' : turn.dispatchState,
        ...(uncertain && journal ? { usageJournal: operatorJson({ ...journal, phase: 'UNKNOWN' }) } : {}),
        input: Prisma.DbNull, result: Prisma.DbNull, workerSlot: null, leaseUntil: null, leaseToken: { increment: 1 },
      } });
      if (turn.status === 'RUNNING') this.abort(turn.id);
    }
    await tx.learningCompanionTurn.updateMany({ where: { conversationId: conversation.id, writerGeneration }, data: { input: Prisma.DbNull, result: Prisma.DbNull } });
    await tx.learningCompanionConversation.update({ where: { id: conversation.id }, data: {
      status: 'EXPIRED', revision: { increment: 1 },
    } });
    return true;
  }

  private async expireConversationIfDue(actor: TaskActor, id: string, now: Date) {
    const current = await this.prisma.learningCompanionConversation.findFirst({ where: { id, ownerId: actor.userId } });
    if (!current || current.status !== 'ACTIVE' || current.payloadExpiresAt > now) return;
    await this.prisma.$transaction(async (tx) => {
      await operatorAdmissionLock(tx);
      let generation: number;
      try { generation = await this.activeGeneration(tx); } catch { return; }
      const conversation = await this.lockConversation(tx, id);
      if (conversation.ownerId !== actor.userId) throw operatorError('NOT_FOUND', 404);
      await this.expireConversation(tx, conversation, now, generation);
    });
  }

  async cleanupExpired(now = new Date(), limit = 100): Promise<{ expiredConversations: number; purgedPayloads: number; purgedMetadata: number; releasedSlots: number }> {
    if (!Number.isFinite(now.getTime()) || !Number.isSafeInteger(limit) || limit < 1 || limit > 1000) throw operatorError('INVALID_INPUT', 400);
    return this.prisma.$transaction(async (tx) => {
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
        if (await this.expireConversation(tx, conversation, now, writerGeneration)) expiredConversations++;
      }
      const payloadRows = await tx.learningCompanionTurn.findMany({ where: { writerGeneration, payloadExpiresAt: { lte: now },
        OR: [{ input: { not: Prisma.DbNull } }, { result: { not: Prisma.DbNull } }] }, take: limit, select: { id: true } });
      if (payloadRows.length) {
        await tx.learningCompanionTurn.updateMany({ where: { id: { in: payloadRows.map((row) => row.id) }, writerGeneration }, data: { input: Prisma.DbNull, result: Prisma.DbNull } });
        purgedPayloads = payloadRows.length;
      }
      const metadata = await tx.learningCompanionConversation.findMany({ where: { status: { in: ['DELETED', 'EXPIRED'] }, metadataExpiresAt: { lte: now },
        turns: { none: { status: 'UNKNOWN' } } }, take: limit, select: { id: true } });
      if (metadata.length) {
        const rows = await tx.learningCompanionConversation.deleteMany({ where: { id: { in: metadata.map((row) => row.id) },
          status: { in: ['DELETED', 'EXPIRED'] }, metadataExpiresAt: { lte: now }, turns: { none: { status: 'UNKNOWN' } } } });
        purgedMetadata = rows.count;
      }
      const staleTurns = await tx.learningCompanionTurn.findMany({ where: { writerGeneration, status: 'RUNNING', workerSlot: { not: null }, leaseUntil: { lte: now } }, take: 2 });
      for (const candidate of staleTurns) {
        const turn = await lockCompanionTurn(tx, candidate.id);
        if (turn.writerGeneration !== writerGeneration || !turn.workerSlot || !turn.leaseUntil || turn.leaseUntil > now) continue;
        const expiredPayload = turn.payloadExpiresAt <= now;
        const uncertain = turn.dispatchState !== 'NOT_SENT';
        const parent = await tx.learningCompanionConversation.findUnique({ where: { id: turn.conversationId }, select: { status: true } });
        const canRequeue = !expiredPayload && parent?.status === 'ACTIVE' && !uncertain;
        const journal = parseBudgetJournal(turn.usageJournal);
        await tx.learningCompanionTurn.updateMany({ where: { id: turn.id, writerGeneration, leaseToken: turn.leaseToken, workerSlot: turn.workerSlot }, data: {
          status: canRequeue ? 'QUEUED' : uncertain ? 'UNKNOWN' : 'CANCELLED',
          ...(!canRequeue ? { reason: uncertain ? 'UNKNOWN_OUTCOME' : expiredPayload ? 'EXPIRED' : 'DELETED' } : {}),
          ...(uncertain && journal ? { usageJournal: operatorJson({ ...journal, phase: 'UNKNOWN' }) } : {}),
          ...(expiredPayload || parent?.status !== 'ACTIVE' || uncertain
            ? { input: Prisma.DbNull, result: Prisma.DbNull, cancelReceipt: Prisma.DbNull } : {}),
          workerSlot: null, leaseUntil: null, leaseToken: { increment: 1 }, revision: { increment: 1 },
        } });
        releasedSlots++;
        if (uncertain) this.abort(turn.id);
      }
      const enabled = this.config.enabled && this.config.mode !== 'OFF' && this.config.profileVersion && this.config.termsVersion;
      if (!enabled || this.config.mode === 'SCRIPTED') await tx.learningCompanionTurn.updateMany({ where: { writerGeneration, status: 'QUEUED', dispatchState: 'NOT_SENT',
        ...(enabled ? { ownerId: { notIn: [...this.config.allowedActors] } } : {}) }, data: {
        status: 'FAILED', reason: 'PROVIDER_DISABLED', revision: { increment: 1 },
        workerSlot: null, leaseUntil: null, leaseToken: { increment: 1 },
      } });
      if (enabled) await tx.learningCompanionTurn.updateMany({ where: { writerGeneration, status: 'QUEUED', dispatchState: 'NOT_SENT', OR: [
        { conversation: { profileVersion: { not: this.config.profileVersion! } } },
        { conversation: { termsVersion: { not: this.config.termsVersion! } } },
      ] }, data: { status: 'FAILED', reason: 'CONSENT_STALE', revision: { increment: 1 },
        workerSlot: null, leaseUntil: null, leaseToken: { increment: 1 },
      } });
      return { expiredConversations, purgedPayloads, purgedMetadata, releasedSlots };
    }, { timeout: 20_000 });
  }

  async claim(): Promise<CompanionLease | null> {
    const profileVersion = this.config.profileVersion;
    const termsVersion = this.config.termsVersion;
    const allowedActors = this.config.allowedActors;
    if (!this.config.enabled || this.config.mode === 'OFF' || this.stopping || !profileVersion || !termsVersion || this.config.mode === 'SCRIPTED' && !allowedActors.length) return null;
    return this.prisma.$transaction(async (tx) => {
      await operatorAdmissionLock(tx);
      const writerGeneration = await this.activeGeneration(tx);
      const now = new Date();
      const expired = await tx.learningCompanionConversation.findMany({ where: { status: 'ACTIVE', payloadExpiresAt: { lte: now } }, take: 100 });
      for (const candidate of expired) await this.expireConversation(tx, await this.lockConversation(tx, candidate.id), now, writerGeneration);

      const stale = await tx.learningCompanionTurn.findMany({ where: { writerGeneration, status: 'RUNNING', workerSlot: { not: null }, leaseUntil: { lte: now } }, take: 2 });
      for (const candidate of stale) {
        const turn = await lockCompanionTurn(tx, candidate.id);
        if (turn.writerGeneration !== writerGeneration || !turn.workerSlot || !turn.leaseUntil || turn.leaseUntil > now) continue;
        const parent = await tx.learningCompanionConversation.findUnique({ where: { id: turn.conversationId }, select: { status: true } });
        const canRequeue = turn.dispatchState === 'NOT_SENT' && turn.payloadExpiresAt > now && parent?.status === 'ACTIVE';
        const journal = parseBudgetJournal(turn.usageJournal);
        await tx.learningCompanionTurn.updateMany({ where: { id: turn.id, writerGeneration, leaseToken: turn.leaseToken, workerSlot: turn.workerSlot }, data: {
          status: canRequeue ? 'QUEUED' : turn.dispatchState !== 'NOT_SENT' ? 'UNKNOWN' : 'CANCELLED',
          ...(!canRequeue ? { reason: turn.dispatchState !== 'NOT_SENT' ? 'UNKNOWN_OUTCOME' : 'EXPIRED' } : {}),
          ...(turn.dispatchState !== 'NOT_SENT' && journal ? { usageJournal: operatorJson({ ...journal, phase: 'UNKNOWN' }) } : {}),
          ...(!canRequeue ? { input: Prisma.DbNull, result: Prisma.DbNull, cancelReceipt: Prisma.DbNull } : {}),
          workerSlot: null, leaseUntil: null, leaseToken: { increment: 1 }, revision: { increment: 1 },
        } });
      }

      const busyTasks = await tx.learningOperatorTask.findMany({ where: { writerGeneration, workerSlot: { not: null } }, select: { workerSlot: true } });
      const busyTurns = await tx.learningCompanionTurn.findMany({ where: { writerGeneration, workerSlot: { not: null } }, select: { workerSlot: true } });
      const workerSlot = Array.from({ length: Math.min(this.config.maxSlots, 2) }, (_, index) => index + 1)
        .find((slot) => !busyTasks.some((row) => row.workerSlot === slot) && !busyTurns.some((row) => row.workerSlot === slot));
      if (!workerSlot) return null;

      const turn = await tx.learningCompanionTurn.findFirst({ where: { writerGeneration, status: 'QUEUED', workerSlot: null, payloadExpiresAt: { gt: now },
        ...(this.config.mode === 'SCRIPTED' ? { ownerId: { in: [...allowedActors] } } : {}),
        conversation: { status: 'ACTIVE', profileVersion, termsVersion } },
        orderBy: [{ acceptedAt: 'asc' }, { id: 'asc' }] });
      if (!turn) return null;
      const task = await tx.learningOperatorTask.findFirst({ where: { writerGeneration, workerSlot: null, expiresAt: { gt: now },
        status: { in: [...OPERATOR_EXECUTING_STATUSES] } }, orderBy: [{ acceptedAt: 'asc' }, { id: 'asc' }] });
      if (task && (task.acceptedAt < turn.acceptedAt || task.acceptedAt.getTime() === turn.acceptedAt.getTime() && task.id.localeCompare(turn.id) < 0)) return null;
      if (await tx.learningOperatorTask.findFirst({ where: { writerGeneration, ownerId: turn.ownerId, status: { in: [...OPERATOR_EXECUTING_STATUSES] }, expiresAt: { gt: now } }, select: { id: true } })) return null;

      const claimedCount = await tx.learningCompanionTurn.updateMany({ where: { id: turn.id, writerGeneration,
        leaseToken: turn.leaseToken, workerSlot: null, status: 'QUEUED' }, data: {
        status: 'RUNNING', revision: { increment: 1 }, workerSlot, leaseToken: { increment: 1 },
        heartbeatAt: now, leaseUntil: new Date(now.getTime() + this.config.leaseMs),
      } });
      if (!claimedCount.count) return null;
      const claimed = await tx.learningCompanionTurn.findUniqueOrThrow({ where: { id: turn.id } });
      return { turnId: claimed.id, conversationId: claimed.conversationId, ownerId: claimed.ownerId,
        leaseToken: claimed.leaseToken, workerSlot, writerGeneration };
    }, { timeout: 15_000 });
  }

  async tick() {
    if (this.ticking || this.stopping || !this.config.enabled || this.config.mode === 'OFF') return;
    this.ticking = true;
    try {
      const active = new Set<Promise<void>>();
      while (!this.stopping) {
        while (!this.stopping && active.size < Math.min(this.config.maxSlots, 2)) {
          const lease = await this.claim();
          if (!lease) break;
          const running = this.run(lease).finally(() => active.delete(running));
          active.add(running);
        }
        if (!active.size) break;
        await Promise.race(active);
      }
      await Promise.all(active);
    } finally {
      this.ticking = false;
    }
  }

  private async run(lease: CompanionLease) {
    const controller = new AbortController();
    this.aborts.set(lease.turnId, controller);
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
    const deadline = setTimeout(() => controller.abort(new Error('TIMEOUT')), this.config.turnTimeoutMs);
    try {
      await this.processTurn(lease, controller.signal);
    } catch {
      console.warn('[CompanionService] Turn execution failed', { turnId: lease.turnId, code: 'TURN_EXECUTION_FAILED', timedOut: controller.signal.aborted });
      const turn = await this.prisma.learningCompanionTurn.findUnique({ where: { id: lease.turnId } }).catch(() => null);
      if (turn?.dispatchState === 'NOT_SENT') {
        await this.finish(lease, 'FAILED', 'UNAVAILABLE', 'NOT_SENT');
      }
      else await this.finish(lease, 'UNKNOWN', 'UNKNOWN_OUTCOME', 'UNKNOWN');
    } finally {
      clearTimeout(deadline);
      clearInterval(heartbeat);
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
        text: answerText.slice(0, COMPANION_BOUNDS.answerChars),
        evidence: 'GENERAL',
        citationRefs: [],
      }],
      groundingStatus: 'GENERAL',
    });
  }

  private async processTurn(lease: CompanionLease, signal: AbortSignal) {
    const row = await this.prisma.learningCompanionTurn.findFirst({ where: { id: lease.turnId, ownerId: lease.ownerId, conversationId: lease.conversationId }, include: { conversation: true } });
    if (!row || row.status !== 'RUNNING' || row.conversation.status !== 'ACTIVE' || row.conversation.payloadExpiresAt <= new Date()) throw operatorError('STALE_TASK');
    if (!this.config.enabled || this.config.mode === 'OFF' || row.conversation.profileVersion !== this.config.profileVersion || row.conversation.termsVersion !== this.config.termsVersion) {
      await this.finish(lease, 'FAILED', 'CONSENT_STALE', 'NOT_SENT');
      return;
    }
    const text = jsonText(row.input);
    if (!text) { await this.finish(lease, 'FAILED', 'INVALID_INPUT', 'NOT_SENT'); return; }
    await this.assertActive({ userId: lease.ownerId, userRole: 'learner', traceId: '' });

    const inputObj = record(row.input) ? row.input : undefined;
    const actor: TaskActor = { userId: lease.ownerId, userRole: 'learner', traceId: `turn-${lease.turnId}` };
    const contextRefs = Array.isArray(inputObj?.contextRefs) ? (inputObj.contextRefs as CompanionContextRef[]) : undefined;
    const contextSnapshot = Array.isArray(inputObj?.contextSnapshot) ? (inputObj.contextSnapshot as CompanionContextSnapshot[]) : undefined;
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
          return !snap || snap.ref.kind !== ctx.ref.kind || snap.contentHash !== ctx.freshness.contentHash
            || snap.roadmapRevision !== ctx.freshness.roadmapRevision;
        });
        if (isStale) {
          await this.finish(lease, 'FAILED', 'SOURCE_UNAVAILABLE', 'NOT_SENT');
          return;
        }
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
      for (const c of resolution.contexts.filter((ctx) => ctx.providerDisposition === 'ELIGIBLE')) {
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

            passageText = parts.join('\n').slice(0, COMPANION_BOUNDS.textChars);
            if (selectedItems.length !== roadmap.placements.length) {
              await this.finish(lease, 'FAILED', 'SOURCE_UNAVAILABLE', 'NOT_SENT');
              return;
            }
          }
        } else if (ref.kind === 'MY_ROADMAP') {
          let detail;
          try { detail = await this.contexts.getUserRoadmapDetail(actor, ref.id, signal); }
          catch {
            if (signal.aborted) throw signal.reason;
            await this.finish(lease, 'FAILED', 'SOURCE_UNAVAILABLE', 'NOT_SENT');
            return;
          }
          if (detail.id !== ref.id || detail.status !== 'ACTIVE' || detail.title !== c.title
            || detail.revision !== c.freshness.roadmapRevision) {
            await this.finish(lease, 'FAILED', 'SOURCE_UNAVAILABLE', 'NOT_SENT');
            return;
          }
          sourceSnapshot = detail;
          citationSource = { kind: 'MY_ROADMAP', sourceId: detail.id, title: detail.title,
            href: `/my-roadmaps/${encodeURIComponent(detail.id)}` };
          const parts = [`Lộ trình cá nhân (My Roadmap): ${detail.title}. Trạng thái: ${detail.status}. Phiên bản: ${detail.revision}.`];
          for (const group of [...detail.groups].sort((a, b) => a.order - b.order)) {
            const items = detail.items.filter((item) => item.groupTitle === group.title).sort((a, b) => a.order - b.order);
            if (items.length) parts.push(`- Giai đoạn "${group.title}": ${items.map((item) => item.title).join(' -> ')}`);
          }
          for (const item of detail.items) {
            selectedItemIds.add(item.itemId);
            selectedItems.push({ id: item.itemId, title: item.title, summary: item.summary });
            if (item.prerequisites.length) {
              parts.push(...item.prerequisites.map((prerequisite) => `- ${prerequisite.title} là môn tiên quyết cần học trước ${item.title}.`));
            }
          }
          passageText = parts.join('\n').slice(0, COMPANION_BOUNDS.textChars);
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
            eligibleContextPassages.push({
              refId: randomUUID(),
              target: { kind: 'CONTEXT' as const, ref, fingerprint: contextFingerprint },
              locator: 'item.summary',
              text: `Môn học trong lộ trình: ${item.title}. Tóm tắt nội dung: ${item.summary || ''}. ${item.outcomes?.length ? `Mục tiêu: ${item.outcomes.join('; ')}` : ''}`.slice(0, COMPANION_BOUNDS.textChars),
              contentHash: personalFingerprint({ text: `Môn học trong lộ trình: ${item.title}. Tóm tắt nội dung: ${item.summary || ''}. ${item.outcomes?.length ? `Mục tiêu: ${item.outcomes.join('; ')}` : ''}`.slice(0, COMPANION_BOUNDS.textChars) }),
              retrievedAt: new Date().toISOString(),
              access: 'PUBLIC' as const,
              providerUseEligible: true as const,
            });
          }
        }
      }
    }

    const hasImages = Array.isArray(inputObj?.imageRefs) && inputObj.imageRefs.length > 0;
    const isActionCandidate = (isAppendRequestCandidate(text) || isCloneRequestCandidate(text) || isAmbiguousActionRequest(text))
      && !isAssentQuery(text) && !isDissentQuery(text) && !isUnsupportedCandidate(text);
    let actionOptions: CompanionActionOptions | undefined;
    if (!hasImages && inputObj?.mode !== 'PRACTICE' && isActionCandidate) {
      try { actionOptions = await this.appendActionOptions(actor, text, signal, contextRefs); }
      catch {
        if (signal.aborted) throw signal.reason;
        await this.finish(lease, 'FAILED', 'SOURCE_UNAVAILABLE', 'NOT_SENT');
        return;
      }
    }

    if (!contextRefs?.length && !hasImages && inputObj?.mode !== 'PRACTICE' && !isActionCandidate && isCatalogDiscoveryQuery(text)) {
      const retrievalBudget = timeoutSignal(signal, Math.min(this.config.retrievalTimeoutMs, this.config.turnTimeoutMs));
      let relatedLearning: CompanionRelatedLearningCard[];
      try {
        if (!this.grounding.lookupCompanionRoadmaps) throw new Error('Companion catalog lookup is unavailable');
        relatedLearning = await this.grounding.lookupCompanionRoadmaps(text, retrievalBudget.signal);
      } catch (error) {
        if (signal.aborted) throw error;
        await this.finish(lease, 'FAILED', 'SOURCE_UNAVAILABLE', 'NOT_SENT');
        return;
      } finally {
        retrievalBudget.close();
      }
      const bundle = companionKnowledgeBundleSchema.parse({ query: text, passages: [], relatedResources: [], relatedLearning,
        retrievalReason: 'NO_MATCH' });
      const draft = companionDraftAnswerSchema.parse({
        groundingStatus: 'GENERAL',
        blocks: [{ text: relatedLearning.length ? 'Đã tìm thấy kết quả trong catalog công khai NexEdu.'
          : 'Hiện NexEdu chưa có Roadmap hoặc Skill phù hợp ở trạng thái được hỗ trợ.', evidence: 'GENERAL', citationRefs: [] }],
      });
      let projected: CompanionAnswer;
      try {
        projected = companionAnswerSchema.parse(await this.grounding.projectCompanionAnswer(draft, bundle, signal));
      } catch {
        await this.finish(lease, 'FAILED', 'SOURCE_UNAVAILABLE', 'NOT_SENT');
        return;
      }
      if (relatedLearning.length && projected.groundingStatus === 'SOURCE_UNAVAILABLE') {
        await this.finish(lease, 'FAILED', 'SOURCE_UNAVAILABLE', 'NOT_SENT');
        return;
      }
      const currentCards = projected.relatedLearning ?? [];
      const currentBundle = companionKnowledgeBundleSchema.parse({ ...bundle, relatedLearning: currentCards });
      const answer = currentCards.length || !relatedLearning.length ? draft : companionDraftAnswerSchema.parse({
        ...draft, blocks: [{ text: 'Kết quả tra cứu vừa thay đổi. Hãy tìm lại để xem thông tin hiện tại.', evidence: 'GENERAL', citationRefs: [] }],
      });
      await this.finish(lease, 'COMPLETED', undefined, 'NOT_SENT', answer, undefined, currentBundle,
        false, undefined, undefined, 'CATALOG_LOOKUP');
      return;
    }

    const previous = await this.prisma.learningCompanionTurn.findMany({ where: { conversationId: lease.conversationId, sequence: { lt: row.sequence },
      status: 'COMPLETED', result: { not: Prisma.DbNull }, input: { not: Prisma.DbNull }, payloadExpiresAt: { gt: new Date() } },
      orderBy: { sequence: 'desc' }, take: Math.ceil(COMPANION_BOUNDS.historyMessages / 2) + 1 });

    let activePendingIntent: CompanionPendingIntent | undefined;
    const isReadMyRoadmapsRequest = /\b(?:danh\s+sach|xem|show|list|read)\b[\s\S]{0,40}\b(?:my\s+roadmap|roadmap\s+cua\s+toi|lo\s+trinh\s+cua\s+toi|lo\s+trinh\s+ca\s+nhan)\b/ui.test(text);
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
        if (isDissentQuery(text) || isReadMyRoadmapsRequest
          || (parsedPending.data.status === 'READY_TO_PREVIEW' && !isAssentQuery(text))) {
          await this.terminalizePendingIntent(actor.userId, lease.conversationId, parsedPending.data.originatingTurnId, actor.traceId);
          break;
        }
        activePendingIntent = parsedPending.data;
        break;
      }
    }

    if (!hasImages && inputObj?.mode !== 'PRACTICE' && isReadMyRoadmapsRequest) {
      await this.executeReadMyRoadmaps(actor, text, lease, signal, 'NOT_SENT', undefined, activePendingIntent);
      return;
    }

    const intentOutcome = this.resolveCompanionIntent({
      text,
      actor,
      contextRefs,
      actionOptions,
      activePendingIntent,
      turnId: lease.turnId,
    });

    if (intentOutcome) {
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
      for (const turn of historyTurns) {
        if (record(turn.result) && turn.result.lineage) continue;
        if (!matchesCurrentContextHistory(turn, contextRefs, contextSnapshot)) continue;
        if (record(turn.input) && (turn.input.kind === 'ACTION_HANDOFF' || turn.input.mode === 'PRACTICE' || turn.input.lineage || turn.input.imageRefs)) continue;
        const userText = jsonText(turn.input);
        const isCatalogLookup = record(turn.result) && turn.result.answerPurpose === 'CATALOG_LOOKUP';
        const historicalGeneralText = isCatalogLookup ? undefined : generalHistoryText(turn.result);
        const priorContextRefs = record(turn.input) && Array.isArray(turn.input.contextRefs) ? turn.input.contextRefs as CompanionContextRef[] : undefined;
        const assistantText = historicalGeneralText ?? (isCatalogLookup || this.config.mode === 'GEMINI' ? undefined
          : answerText(await this.projectStoredAnswer(turn.result, historyProjection.signal, actor, priorContextRefs)));
        if (userText) messages.push({ role: 'user', text: maskOperatorGoal(userText).slice(0, COMPANION_BOUNDS.textChars) });
        if (assistantText) messages.push({ role: 'assistant', text: maskOperatorGoal(assistantText).slice(0, COMPANION_BOUNDS.textChars) });
      }
    } finally { historyProjection.close(); }
    const eligibleTopicChain: string[] = [];
    for (const turn of [...historyTurns].reverse()) {
      if (!isEligibleTopicHistoryTurn(turn)) break;
      const priorQuery = jsonText(turn.input);
      if (priorQuery) eligibleTopicChain.unshift(maskOperatorGoal(priorQuery));
    }
    const relatedQuery = isAmbiguousFollowUp(text) && eligibleTopicChain.length
      ? Array.from(`${eligibleTopicChain.join(' ')} ${maskOperatorGoal(text)}`).slice(-COMPANION_BOUNDS.textChars).join('') : undefined;
    const retrievalBudget = timeoutSignal(signal, Math.min(this.config.retrievalTimeoutMs, this.config.turnTimeoutMs));
    let bundle: CompanionKnowledgeBundle;
    try {
      bundle = companionKnowledgeBundleSchema.parse(await this.grounding.retrieveCompanionKnowledge(text, retrievalBudget.signal,
        relatedQuery ? { relatedQuery: maskOperatorGoal(relatedQuery).slice(0, COMPANION_BOUNDS.textChars) } : undefined));
    } catch (error) {
      if (signal.aborted) throw error;
      bundle = companionKnowledgeBundleSchema.parse({ query: text, passages: [], relatedResources: [], retrievalReason: 'SOURCE_UNAVAILABLE' });
    } finally {
      retrievalBudget.close();
    }
    if (eligibleContextPassages.length > 0) {
      bundle = companionKnowledgeBundleSchema.parse({ query: text, passages: eligibleContextPassages.slice(0, COMPANION_BOUNDS.passages),
        relatedResources: [], retrievalReason: 'MATCH' });
    } else if (this.config.mode === 'GEMINI' && eligibleContextPassages.length === 0) {
      bundle = companionKnowledgeBundleSchema.parse({
        ...bundle,
        passages: [],
        retrievalReason: bundle.retrievalReason === 'SOURCE_UNAVAILABLE' ? 'SOURCE_UNAVAILABLE' : 'NO_MATCH',
      });
    }
    if (signal.aborted) throw signal.reason ?? operatorError('STALE_TASK');
    const boundedMessages = messages.slice(-COMPANION_BOUNDS.historyMessages);
    const input = companionGenerationInputSchema.parse({
      approvedProfile: { id: 'companion.default', version: row.conversation.profileVersion }, query: text,
      messages: boundedMessages, passages: bundle.passages, retrievalReason: bundle.retrievalReason,
      ...(actionOptions ? { actionOptions } : {}),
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

    const dispatchJournal = await this.prepareDispatch(lease);
    if (!dispatchJournal) return;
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
    if (resolvedContexts && contextRefs?.length) {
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
    try {
      const remaining = Math.max(1, this.config.turnTimeoutMs - 1);
      const providerSignal = timeoutSignal(signal, remaining);
      try {
        rawGenerated = imagePart
          ? await this.provider.generateCompanionAnswer(input, providerSignal.signal, imagePart, {
            actorId: lease.ownerId, conversationId: lease.conversationId, turnId: lease.turnId,
            requestId: dispatchJournal.requestId, turnRevision: row.revision,
          })
          : await this.provider.generateCompanionAnswer(input, providerSignal.signal, undefined, {
            actorId: lease.ownerId, conversationId: lease.conversationId, turnId: lease.turnId,
            requestId: dispatchJournal.requestId, turnRevision: row.revision,
          });
      }
      finally { providerSignal.close(); }
    } catch (error) {
      const failure = providerFailure(error);
      if (failure.definitelyNotSent) await this.finish(lease, 'FAILED', safeProviderFailureReason(error), 'NOT_SENT', undefined, failure.usage);
      else if (failure.usage) await this.finish(lease, 'FAILED', 'PROVIDER_RESPONSE_INVALID', 'SENT', undefined, failure.usage);
      else await this.finish(lease, 'UNKNOWN', record(error) && error.code === 'PROVIDER_TIMEOUT'
        ? 'PROVIDER_TIMEOUT_UNKNOWN' : 'UNKNOWN_OUTCOME', 'UNKNOWN', undefined, failure.usage);
      return;
    }

    const parsedGenerated = companionGenerationResultSchema.safeParse(rawGenerated);
    if (!parsedGenerated.success) {
      const usage = record(rawGenerated) ? providerUsage(rawGenerated.usage) : undefined;
      if (this.config.mode === 'GEMINI' && usage) {
        await this.finish(lease, 'FAILED', 'PROVIDER_RESPONSE_INVALID', 'SENT', undefined, usage);
      } else if (this.config.mode === 'SCRIPTED') {
        await this.finish(lease, 'FAILED', 'PROVIDER_RESPONSE_INVALID', 'NOT_SENT');
      } else {
        await this.finish(lease, 'UNKNOWN', 'UNKNOWN_OUTCOME', 'UNKNOWN');
      }
      return;
    }
    generated = parsedGenerated.data;

    if (generated.dispatch.state === 'NOT_SENT' && this.config.mode !== 'SCRIPTED') {
      await this.finish(lease, 'FAILED', 'UNAVAILABLE', 'NOT_SENT', undefined, generated.usage);
      return;
    }
    if (generated.dispatch.state === 'UNKNOWN') {
      await this.finish(lease, 'UNKNOWN', 'UNKNOWN_OUTCOME', 'UNKNOWN', undefined, generated.usage);
      return;
    }
    if (contextRefs?.length) {
      try { contextCitations = await this.currentContextCitations(actor, contextRefs, bundle, signal, resolvedContexts); }
      catch {
        if (signal.aborted) throw signal.reason;
        await this.finish(lease, 'FAILED', 'SOURCE_UNAVAILABLE', generated.dispatch.state, undefined, generated.usage);
        return;
      }
    }
    const actionDecision = companionActionDecisionSchema.parse(generated.actionDecision);
    const destination = actionDecision.kind === 'PREPARE_ROADMAP' ? actionDecision.destination : undefined;
    const invalidAppend = destination?.kind === 'APPEND'
      && (!actionOptions?.ownedRoadmaps.some((roadmap) => roadmap.roadmapId === destination.roadmapId)
        || !actionOptions.publicSkills.some((skill) => skill.skillRoadmapId === destination.skillRoadmapId));
    const invalidClone = destination?.kind === 'CLONE'
      && (!actionOptions?.publicRoadmaps?.some((r) => r.roadmapId === destination.sourceRoadmapId));
    if (invalidAppend || invalidClone || (actionOptions && destination?.kind === 'CREATE' && !actionOptions.publicRoadmaps?.length)) {
      await this.finish(lease, 'FAILED', 'PROVIDER_RESPONSE_INVALID', generated.dispatch.state, undefined, generated.usage);
      return;
    }
    if (actionDecision.kind === 'READ_MY_ROADMAPS') {
      await this.executeReadMyRoadmaps(actor, text, lease, signal, generated.dispatch.state, generated.usage, activePendingIntent);
      return;
    }
    if (this.config.mode === 'GEMINI' && hasGroundedContent(generated.answer) && bundle.passages.length === 0) {
      await this.finish(lease, 'FAILED', 'PROVIDER_RESPONSE_INVALID', 'SENT', undefined, generated.usage);
      return;
    }

    const projectionBudget = Math.max(1, this.config.turnTimeoutMs - 1);
    const projectionSignal = timeoutSignal(signal, projectionBudget);
    const finalContextSummary = resolvedContexts?.contexts.map((context) => ({ ref: context.ref, title: context.title.slice(0, 200),
      providerDisposition: context.providerDisposition }));
    try {
      const projected = await this.projectStoredAnswer({ answer: generated.answer, knowledgeBundle: bundle }, projectionSignal.signal,
        actor, contextRefs, contextCitations);
      if (hasGroundedContent(generated.answer) && projected.groundingStatus === 'SOURCE_UNAVAILABLE') throw operatorError('SOURCE_UNAVAILABLE', 503);
      const answer = companionDraftAnswerSchema.parse({ ...generated.answer, actionDecision });
      await this.finish(lease, 'COMPLETED', undefined, generated.dispatch.state, answer, generated.usage, bundle,
        historyTruncated || generated.truncated === true, undefined, finalContextSummary);
    } catch {
      await this.finish(lease, 'FAILED', 'SOURCE_UNAVAILABLE', generated.dispatch.state, undefined, generated.usage);
    } finally {
      projectionSignal.close();
    }
  }

  private async prepareDispatch(lease: CompanionLease): Promise<CompanionBudgetJournal | undefined> {
    return this.prisma.$transaction(async (tx) => {
      await operatorAdmissionLock(tx);
      const turn = await lockCompanionTurn(tx, lease.turnId);
      assertCompanionLease(turn, lease);
      if (this.config.mode !== 'GEMINI' || !this.config.enabled) throw operatorError('UNAVAILABLE', 503);
      const existing = parseBudgetJournal(turn.usageJournal);
      const journal = existing ?? { requestId: deriveCompanionCapabilityRequestId(lease.ownerId, lease.turnId), phase: 'NOT_SENT' as const };
      const updated = await tx.learningCompanionTurn.updateMany({ where: { id: turn.id, writerGeneration: lease.writerGeneration,
        leaseToken: lease.leaseToken, workerSlot: lease.workerSlot, status: 'RUNNING' }, data: {
        usageJournal: operatorJson({ ...journal, providerMode: this.config.mode }),
      } });
      if (!updated.count) throw operatorError('STALE_TASK');
      return journal;
    }, { timeout: 15_000 });
  }

  private async finish(lease: CompanionLease, status: CompanionTurnView['status'], reason: string | undefined,
    dispatchState: 'NOT_SENT' | 'SENT' | 'UNKNOWN', answer?: CompanionDraftAnswer, usage?: OperatorUsage,
    knowledgeBundle?: CompanionKnowledgeBundle, truncated = false, practice?: CompanionPracticeResult,
    contextSummary?: Array<{ ref: CompanionContextRef; title: string; providerDisposition: CompanionProviderDisposition }>,
    answerPurpose?: CompanionTurnView['answerPurpose'],
    pendingIntent?: CompanionPendingIntent) {
    const current = await this.prisma.learningCompanionTurn.findUnique({ where: { id: lease.turnId }, select: { usageJournal: true } });
    let journal = parseBudgetJournal(current?.usageJournal);
    let projection: Awaited<ReturnType<NonNullable<CompanionAnswerGenerator['getUsageProjection']>>> | undefined;
    if (journal && this.provider.getUsageProjection) {
      try { projection = await this.provider.getUsageProjection(journal.requestId); } catch { /* Central usage remains the authority; display projection may be unavailable. */ }
    }
    await this.prisma.$transaction(async (tx) => {
      await operatorAdmissionLock(tx);
      const turn = await lockCompanionTurn(tx, lease.turnId);
      if (turn.leaseToken !== lease.leaseToken || turn.writerGeneration !== lease.writerGeneration
        || turn.workerSlot !== lease.workerSlot || turn.status !== 'RUNNING') return;
      const actualDispatchState = projection?.generateDispatchState ?? dispatchState;
      const actualStatus = projection?.generateDispatchState === 'UNKNOWN' && status !== 'UNKNOWN' ? 'UNKNOWN' : status;
      journal = parseBudgetJournal(turn.usageJournal) ?? journal;
      if (journal) journal = { ...journal, phase: actualDispatchState,
        ...(projection ? { attemptIds: projection.attemptIds.slice(0, 8), reservedUsdMicros: projection.reservedUsdMicros,
          actualUsdMicros: projection.actualUsdMicros } : {}) };
      const updated = await tx.learningCompanionTurn.updateMany({ where: { id: turn.id, writerGeneration: lease.writerGeneration,
        leaseToken: lease.leaseToken, workerSlot: lease.workerSlot, status: 'RUNNING' }, data: {
        status: actualStatus, revision: { increment: 1 }, dispatchState: actualDispatchState,
        ...(actualStatus === 'UNKNOWN' ? { reason: 'UNKNOWN_OUTCOME' } : reason ? { reason } : { reason: null }),
        ...(actualStatus !== 'UNKNOWN' && practice ? {result: operatorJson({payloadVersion: 2, practice, reveals: {}, receipts: [], truncated})}
          : actualStatus !== 'UNKNOWN' && answer && knowledgeBundle ? { result: operatorJson({ answer, knowledgeBundle, truncated,
            ...(contextSummary ? { contextSummary } : {}), ...(answerPurpose ? { answerPurpose } : {}),
            ...(pendingIntent ? { pendingIntent } : {}) }) } : { result: Prisma.DbNull }),
        ...(actualStatus === 'UNKNOWN' ? { input: Prisma.DbNull, cancelReceipt: Prisma.DbNull } : {}),
        ...(journal ? { usageJournal: operatorJson(journal) } : {}),
        workerSlot: null, leaseUntil: null, leaseToken: { increment: 1 },
      } });
      if (!updated.count) throw operatorError('STALE_TASK');
    }, { timeout: 15_000 });
  }
}
