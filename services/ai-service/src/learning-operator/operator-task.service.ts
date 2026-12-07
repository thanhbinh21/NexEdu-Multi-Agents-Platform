import { createHash, randomUUID } from 'node:crypto';
import { Prisma } from '../generated/prisma/index.js';
import { z } from 'zod';
import type { LearningOperatorOperation, LearningOperatorTask } from '../generated/prisma/index.js';
import { cancelOperatorTaskInputSchema, confirmOperatorTaskInputSchema, ownerItemActionInputV2Schema, recoverOperatorTaskInputSchema,
  respondOperatorTaskInputSchema, reviseOperatorProposalInputSchema, sendOperatorMessageInputSchema, startOperatorTaskInputSchema } from '@lms/types';
import { operatorDecisionSchema, ownerPrepareRequestSchema } from '@lms/types';
import { ownerAdmissionSchema, ownerCommandAckSchema, ownerControlAckSchema, ownerGrantAckSchema, ownerInvalidateRequestSchema,
  ownerDispatchResolutionSchema, ownerReadbackOutcomeSchema, ownerRecoveryEvidenceSchema } from '@lms/types';
import type { OperatorReadbackOutcome, OperatorTaskMessage, OwnerAdmission, OwnerDispatchResolution, OwnerRecoveryEvidence } from '@lms/types';
import type { AiAgentJob, AiBackgroundJob } from '@lms/types';
import { PrismaService } from '../infrastructure/prisma/prisma.service.js';
import { recordAiTaskTerminal } from '../observability/ai-runtime-metrics.service.js';
import { deriveAgentTaskId, serviceBodyHash } from '@lms/nestjs-common';
import { AI_POLICY } from '../agent-core/policies/ai-policy.js';
import type { AiUsageProjection } from '../capabilities/ai-capability.service.js';
import { isAgentPolicyEnabled } from '../agent-core/policies/actor-policy.js';
import { developmentSession } from '../agent-core/policies/development-session.js';
import { browserLiveSession } from '../qualification/browser-live-session.js';
import { AgentRuntimeError } from '../agent-core/agent-runtime.error.js';
import { completeOwnerReconcile, failOwnerReconcile, retryOwnerReconcile } from './jobs/agent-job-outbox.js';
import { allocateExecutionSlot, bindBackgroundJob, lockBackgroundJob } from './jobs/background-job-claim.js';
import { loadAuthorityCapacityPolicy } from '../learning-research/research-scheduling.js';
import { allowsBackgroundClaim, readBackgroundTransportLane } from './jobs/background-job-lane.js';
import { enqueueBackgroundJob } from './jobs/background-job-outbox.js';
import { stableOwnerCommandId, stableOwnerOperationId } from './operator-tools.js';
import { readCompanionRecoveryLocator } from '../learning-companion/companion-read-journal.js';
import { isAiQualificationRuntime } from '../process-role.js';
import { classifyInferenceFallback, deriveFallbackCapabilityRequestId, inferenceFallbackV1Schema } from '../infrastructure/llm/inference-fallback.js';

export const LIVE_OPERATOR_STATUSES = ['QUEUED', 'RUNNING', 'WAITING_INPUT', 'WAITING_CONFIRMATION', 'APPLY_QUEUED', 'VERIFYING'];
export const operatorRequestHash = serviceBodyHash;
const isOperatorRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
export type OperatorEditIntentInput = { goal: string; target: { planId: string; expectedRevision: number } };
export type OperatorRequirements = { originalGoal: string; userInputs: Array<{ id: string; text: string }>; latestUserInputId?: string };

export function projectOperatorRequirements(task: Pick<LearningOperatorTask, 'id' | 'payload'>): OperatorRequirements {
  const payload = task.payload && typeof task.payload === 'object' && !Array.isArray(task.payload)
    ? task.payload as Record<string, unknown> : {};
  const originalGoal = typeof payload.goal === 'string' ? maskOperatorGoal(payload.goal) : '';
  const userInputs: OperatorRequirements['userInputs'] = [];
  const seen = new Set<string>();
  const syntheticConfirmationMessageIds = new Set(Array.isArray(payload.syntheticConfirmationMessageIds)
    ? payload.syntheticConfirmationMessageIds.filter((id): id is string => typeof id === 'string').slice(-128) : []);
  const messages = Array.isArray(payload.messages) ? payload.messages : [];
  const canonicalMessageIds = new Set(messages.flatMap(value => isOperatorRecord(value) && value.role === 'user'
    && typeof value.id === 'string' && typeof value.text === 'string' ? [value.id] : []));
  let latestMessageId: string | undefined;
  const add = (id: string, text: string) => {
    if (!text || seen.has(id) || syntheticConfirmationMessageIds.has(id)) return;
    seen.add(id);
    userInputs.push({ id, text: maskOperatorGoal(text) });
  };
  if (Array.isArray(payload.answers)) payload.answers.forEach((value, index) => {
    if (!isOperatorRecord(value) || typeof value.answer !== 'string') return;
    const id = typeof value.requestId === 'string' ? value.requestId : `${task.id}:answer:${index}`;
    if (!canonicalMessageIds.has(id)) add(id, value.answer);
  });
  for (const value of messages) {
    if (!isOperatorRecord(value) || value.role !== 'user' || typeof value.id !== 'string' || typeof value.text !== 'string') continue;
    add(value.id, value.text);
    if (value.text && !syntheticConfirmationMessageIds.has(value.id)) latestMessageId = value.id;
  }
  const latestUserInputId = latestMessageId ?? userInputs.at(-1)?.id;
  return { originalGoal, userInputs, ...(latestUserInputId ? { latestUserInputId } : {}) };
}

export function parseOperatorEditIntentInput(value: unknown): OperatorEditIntentInput | undefined {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return undefined;
  const input = value as Record<string, unknown>;
  if (input.kind !== 'EDIT_OWNED_ROADMAP' || typeof input.goal !== 'string'
    || typeof input.target !== 'object' || input.target === null || Array.isArray(input.target)) return undefined;
  const target = input.target as Record<string, unknown>;
  if (typeof target.planId !== 'string' || !Number.isSafeInteger(target.expectedRevision)) return undefined;
  return { goal: input.goal, target: { planId: target.planId, expectedRevision: target.expectedRevision as number } };
}
export const isLiveOperatorStatus = (status: string) => LIVE_OPERATOR_STATUSES.includes(status);
export const operatorJson = (value: unknown) => value as Prisma.InputJsonValue;
export function retainedInferenceSources(task: LearningOperatorTask): string[] {
  const checkpoint = task.checkpoint && typeof task.checkpoint === 'object' && !Array.isArray(task.checkpoint) ? task.checkpoint : undefined;
  const claim = inferenceFallbackV1Schema.safeParse(checkpoint?.inferenceFallback);
  const binding = checkpoint?.inferenceSourceBinding;
  const payload = task.payload && typeof task.payload === 'object' && !Array.isArray(task.payload) ? task.payload : undefined;
  const consent = payload?.backupConsent;
  return claim.success && binding && typeof binding === 'object' && !Array.isArray(binding)
    && binding.requestId === claim.data.sourceRequestId && binding.ownerDispatchAtSwitch === 'NOT_SENT'
    && typeof binding.inputHash === 'string' && /^[a-f0-9]{64}$/u.test(binding.inputHash)
    && binding.profileVersion === task.profileVersion
    && consent && typeof consent === 'object' && !Array.isArray(consent)
    && consent.accepted === true && consent.profileVersion === binding.backupProfileVersion
    && consent.termsVersion === binding.backupTermsVersion
    ? [claim.data.sourceRequestId] : [];
}
export const operatorError = (reason: string, status = 409) => new AgentRuntimeError(reason, status);
const OPERATOR_TRANSCRIPT_MAX_BYTES = 8_000;
// shortcut: assumes assistant text stays within 1,000 UTF-16 units; increase the reserve if that contract grows.
const OPERATOR_ASSISTANT_REPLY_RESERVE_BYTES = 3_200;
export function appendOperatorTaskMessage(payload: Record<string, unknown>, message: OperatorTaskMessage,
  options?: { optional: true }): Record<string, unknown> {
  const messages = Array.isArray(payload.messages) ? payload.messages : [];
  const next = [...messages, message];
  if (Buffer.byteLength(JSON.stringify(next)) > OPERATOR_TRANSCRIPT_MAX_BYTES) {
    if (options?.optional) return payload;
    throw operatorError('QUOTA_EXCEEDED', 429);
  }
  return { ...payload, messages: next };
}
const TERMINAL_STATUSES = ['COMPLETED', 'PARTIAL', 'FAILED', 'CANCELLED', 'EXPIRED'];
const DISCOVERABLE_OPERATOR_STATUSES = [...LIVE_OPERATOR_STATUSES, 'UNKNOWN', 'PARTIAL'];
const OPERATOR_TASK_PAGE_SIZE = 20;
const PENDING_OPERATION_STATUSES = ['DRAFT', 'CONFIRMED', 'APPLYING'];
const REVOCABLE_OPERATION_STATUSES = ['DRAFT', 'CONFIRMED'];

type OperatorTaskCursor = { acceptedAt: string; id: string };

function parseOperatorTaskCursor(cursor?: string): OperatorTaskCursor | undefined {
  if (cursor === undefined) return undefined;
  if (cursor.length > 256) throw operatorError('INVALID_INPUT', 400);
  try {
    const decoded = JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8')) as unknown;
    const parsed = z.object({ acceptedAt: z.string().datetime(), id: z.string().uuid() }).strict().safeParse(decoded);
    if (!parsed.success || Buffer.from(cursor, 'base64url').toString('base64url') !== cursor) throw operatorError('INVALID_INPUT', 400);
    return parsed.data;
  } catch {
    throw operatorError('INVALID_INPUT', 400);
  }
}

function encodeOperatorTaskCursor(row: { acceptedAt: Date; id: string }) {
  return Buffer.from(JSON.stringify({ acceptedAt: row.acceptedAt.toISOString(), id: row.id })).toString('base64url');
}

export function maskOperatorGoal(value: string): string {
  return value
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/gu, '')
    .replace(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/giu, '[email]')
    .replace(/\b(?:bearer\s+)?(?:sk-[A-Z0-9_-]{12,}|gsk_[A-Z0-9_-]{20,}|AIza[A-Z0-9_-]{20,}|gh[pousr]_[A-Z0-9]{20,}|xox[baprs]-[A-Z0-9-]{12,})\b/giu, '[token]')
    .replace(/\b(?:password|passwd|api[_ -]?key|access[_ -]?token|secret)\s*[:=]\s*[^\s,;]+/giu, '[credential]')
    .replace(/\+?\d[\d ().-]{7,}\d/gu, '[phone]');
}

export type ProjectedOperatorSkill = {
  roadmapId: string;
  title: string;
  scopeRead: boolean;
  facts?: Record<string, unknown>;
  fingerprint?: string;
  sourceRefs: string[];
};

export function projectOperatorCheckpointSkills(checkpoint: {
  context?: Record<string, unknown>;
  observations?: unknown[];
}): ProjectedOperatorSkill[] {
  const isRec = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
  const context = isRec(checkpoint.context) ? checkpoint.context : {};
  const observedSkills = isRec(context.observedSkills) ? context.observedSkills : {};
  const readSkills = Array.isArray(context.readSkills) ? context.readSkills : [];
  const snapshots = isRec(context.observedSkillSnapshots) ? context.observedSkillSnapshots : {};
  const observations = Array.isArray(checkpoint.observations) ? checkpoint.observations.filter(isRec) : [];
  const skills: ProjectedOperatorSkill[] = [];
  for (const rawSkill of Object.values(observedSkills)) {
    if (!isRec(rawSkill)) continue;
    const ref = isRec(rawSkill.catalogRef) ? rawSkill.catalogRef : undefined;
    const refId = typeof ref?.id === 'string' ? ref.id : undefined;
    if (ref?.kind !== 'ROADMAP' || !refId || skills.some(row => row.roadmapId === refId)) continue;
    const title = typeof rawSkill.label === 'string' ? maskOperatorGoal(rawSkill.label).trim().slice(0, 120) : '';
    if (!title) continue;
    const read = [...observations].reverse().find(row => row.name === 'read_skill'
      && isRec(row.args) && row.args.roadmapId === refId && isRec(row.observation) && row.observation.status === 'data');
    const data = read && isRec(read.observation) && isRec(read.observation.data) ? read.observation.data : undefined;
    const fingerprint = typeof snapshots[refId] === 'string' ? snapshots[refId] : undefined;
    skills.push({
      roadmapId: refId,
      title,
      scopeRead: readSkills.includes(refId),
      ...(data ? { facts: data } : {}),
      ...(fingerprint ? { fingerprint } : {}),
      sourceRefs: [`ROADMAP:${refId}`],
    });
    if (skills.length === 8) break;
  }
  return skills;
}

function hasUnavailableReadObservation(value: unknown): boolean {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false;
  const checkpoint = value as Record<string, unknown>;
  if (typeof checkpoint.pendingAiRequestId === 'string' || checkpoint.pendingOwnerPrepare !== undefined) return false;
  if (!Array.isArray(checkpoint.observations)) return false;
  const latest = checkpoint.observations.at(-1);
  if (typeof latest !== 'object' || latest === null || Array.isArray(latest)) return false;
  const row = latest as Record<string, unknown>;
  if (!['search_skills', 'read_skill', 'read_item'].includes(String(row.name))) return false;
  if (typeof row.observation !== 'object' || row.observation === null || Array.isArray(row.observation)) return false;
  return ['unavailable', 'retryable'].includes(String((row.observation as Record<string, unknown>).status));
}

export function legacyOperatorTaskMessages(taskId: string, checkpoint: unknown, acceptedAt: Date | null): OperatorTaskMessage[] {
  const value = typeof checkpoint === 'object' && checkpoint !== null && !Array.isArray(checkpoint)
    ? checkpoint as Record<string, unknown> : {};
  const createdAt = acceptedAt instanceof Date ? acceptedAt.toISOString() : new Date(0).toISOString();
  const messages: OperatorTaskMessage[] = [];
  const conversation = Array.isArray(value.conversation) ? value.conversation.flatMap((entry) => {
    if (typeof entry !== 'object' || entry === null || Array.isArray(entry)) return [];
    const turn = entry as Record<string, unknown>;
    return typeof turn.question === 'string' && typeof turn.answer === 'string'
      ? [{ question: maskOperatorGoal(turn.question).slice(0, 500), answer: maskOperatorGoal(turn.answer).slice(0, 4000) }] : [];
  }).slice(-3) : [];
  conversation.forEach((turn, index) => {
    messages.push({ id: `${taskId}:question:${index}`, role: 'assistant', text: turn.question, createdAt });
    messages.push({ id: `${taskId}:answer:${index}`, role: 'user', text: turn.answer, createdAt });
  });
  if (typeof value.question === 'string') messages.push({ id: `${taskId}:question:current`, role: 'assistant',
    text: maskOperatorGoal(value.question).slice(0, 500), createdAt });
  return messages;
}

export interface TaskPolicy {
  enabled: boolean; allowApply: boolean; version: string; manifestVersion: string; profileVersion: string;
  maxLiveTasks: number; maxActorTasks: number; maxSlots: number;
  taskTtlMs: number; workingTtlMs: number; metadataTtlMs: number;
  maxActiveMs: number; maxCalls: number; maxTools: number; leaseMs: number;
  evaluationProfile?: { mode: 'DETERMINISTIC' | 'AI_WORKFLOW'; batchId: string; batchStartDay: Date; profileVersion: string };
  providerEnabled?: boolean;
  fixtureTextHashes?: readonly string[];
  provider?: { termsVersion: string; profileVersion: string; id?: string; model?: string; disclosure?: string };
}

export interface TaskActor { userId: string; userRole: string; traceId: string }
export interface OperatorLease {
  taskId: string; ownerId: string; leaseToken: number; workerSlot: number; writerGeneration: number;
  executionMode?: string; traceId?: string; inferenceFallbackRootRequestId?: string;
}
export interface CompositionChildBudgetV1 {
  version: 1;
  parentTurnId: string;
  stepId: string;
  compositionRevision: number;
  remaining: { generationSlots: number; readSlots: number; toolSlots: number; activeMs: number };
}
export interface CompositionChildUsageV1 {
  taskId: string;
  parentTurnId: string;
  stepId: string;
  compositionRevision: number;
  used: { generationSlots: number; readSlots: number; toolSlots: number; activeMs: number };
  attempts: Array<{ attemptId: string; phase: string; dispatchState: string; ref: string }>;
}
export interface CompanionTaskBinding { conversationId: string; turnId: string; requestHash: string; compositionChild?: CompositionChildBudgetV1 }

const compositionChildBudgetSchema = z.object({
  version: z.literal(1), parentTurnId: z.string().uuid(), stepId: z.string().trim().min(1).max(120),
  compositionRevision: z.number().int().positive().max(Number.MAX_SAFE_INTEGER),
  remaining: z.object({ generationSlots: z.number().int().min(0).max(8), readSlots: z.number().int().min(0).max(8),
    toolSlots: z.number().int().min(0).max(12), activeMs: z.number().int().min(0).max(120_000) }).strict(),
}).strict();

export function operatorTaskBudget(policy: Pick<TaskPolicy, 'maxCalls' | 'maxTools' | 'maxActiveMs'>, child?: unknown) {
  const base = { generationSlots: policy.maxCalls, readSlots: 8, toolSlots: policy.maxTools, activeMs: policy.maxActiveMs };
  if (child === undefined) return base;
  const parsed = compositionChildBudgetSchema.safeParse(child);
  if (!parsed.success) throw operatorError('INVALID_INPUT', 400);
  return {
    generationSlots: Math.min(base.generationSlots, parsed.data.remaining.generationSlots),
    readSlots: Math.min(base.readSlots, parsed.data.remaining.readSlots),
    toolSlots: Math.min(base.toolSlots, parsed.data.remaining.toolSlots),
    activeMs: Math.min(base.activeMs, parsed.data.remaining.activeMs),
  };
}

function trustedCompositionChild(child: unknown): CompositionChildBudgetV1 | undefined {
  if (child === undefined) return undefined;
  const parsed = compositionChildBudgetSchema.safeParse(child);
  if (!parsed.success) throw operatorError('INVALID_INPUT', 400);
  return parsed.data;
}

function safeTraceId(value: unknown): string | undefined {
  return typeof value === 'string' && /^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/u.test(value) ? value : undefined;
}

/**
 * Universal admission lock rank (§8.2):
 * (1) ai_runtime_authorities['ai'] FOR UPDATE -> (2) learning-operator:admission:v1 advisory lock.
 * Guarded for mock Prisma unit tests that only stub $executeRaw.
 */
export async function operatorAdmissionLock(
  tx: Prisma.TransactionClient,
  options?: { authorityAlreadyLocked?: boolean },
) {
  if (!options?.authorityAlreadyLocked && typeof tx.$queryRaw === 'function') {
    await tx.$queryRaw`SELECT id FROM ai_runtime_authorities WHERE id = 'ai' FOR UPDATE`;
  }
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('learning-operator:admission:v1'))`;
}
export async function lockOperatorTask(tx: Prisma.TransactionClient, taskId: string) {
  await tx.$queryRaw`SELECT id FROM learning_operator_tasks WHERE id = ${taskId} FOR UPDATE`;
  const task = await tx.learningOperatorTask.findUnique({ where: { id: taskId } });
  if (!task) throw operatorError('NOT_FOUND', 404);
  return task;
}
export async function lockCompanionTurn(tx: Prisma.TransactionClient, turnId: string) {
  await tx.$queryRaw`SELECT id FROM learning_companion_turns WHERE id = ${turnId} FOR UPDATE`;
  const turn = await tx.learningCompanionTurn.findUnique({ where: { id: turnId } });
  if (!turn) throw operatorError('NOT_FOUND', 404);
  return turn;
}
export function assertOperatorLease(task: LearningOperatorTask, lease: OperatorLease, now = new Date()) {
  if (![1, 2].includes(task.workerSlot ?? 0) || task.ownerId !== lease.ownerId || task.leaseToken !== lease.leaseToken || task.workerSlot !== lease.workerSlot
    || task.writerGeneration !== lease.writerGeneration
    || lease.executionMode !== undefined && task.executionMode !== lease.executionMode
    || !task.leaseUntil || task.leaseUntil <= now || !isLiveOperatorStatus(task.status) || task.expiresAt <= now) throw operatorError('STALE_TASK');
}

export class OperatorTaskService {
  private readonly jobEnqueuedListeners = new Set<() => void>();

  constructor(readonly prisma: PrismaService, public policy: TaskPolicy,
    private readonly assertCapacityAvailable: (backupConsent?: { accepted: true; profileVersion: string; termsVersion: string }) => Promise<void> = async () => {},
    private readonly lookupProviderRequest?: (requestId: string) => Promise<AiUsageProjection>,
    readonly getBackupConsentProfile?: () => Promise<{ profileVersion: string; termsVersion: string; disclosure: string; provider?: 'groq' | 'deepseek' | 'openrouter' | 'openai-compatible'; model?: string } | undefined>,
    private readonly currentRuntimeProfile?: (actor?: TaskActor) => Promise<import('@lms/nestjs-common').AiCapabilityProfile | undefined>) {}

  async refreshRuntimePolicy(actor?: TaskActor) {
    if (!this.currentRuntimeProfile || this.policy.evaluationProfile?.mode === 'DETERMINISTIC') return;
    const current = await this.currentRuntimeProfile(actor);
    this.policy = { ...this.policy, enabled: Boolean(current?.enabled && current.configured), providerEnabled: Boolean(current?.enabled && current.configured),
      ...(current?.profileVersion && current.termsVersion ? { profileVersion: current.profileVersion,
        provider: { id: current.provider ?? undefined, model: current.model ?? undefined, profileVersion: current.profileVersion,
          termsVersion: current.termsVersion, disclosure: current.disclosure } } : {}) };
  }

  onJobEnqueued(listener: () => void): () => void {
    this.jobEnqueuedListeners.add(listener);
    return () => { this.jobEnqueuedListeners.delete(listener); };
  }

  private emitJobEnqueued(): void {
    for (const listener of this.jobEnqueuedListeners) {
      try { listener(); } catch { /* Wakeup listeners must not break task persistence. */ }
    }
  }

  private async assertBackupConsent(input: import('@lms/types').StartOperatorTaskInput) {
    if (input.kind !== 'GOAL_TO_SKILLS' || !input.backupConsent) return;
    const profile = await this.getBackupConsentProfile?.();
    if (!profile || input.backupConsent.profileVersion !== profile.profileVersion
      || input.backupConsent.termsVersion !== profile.termsVersion) throw operatorError('CONSENT_STALE');
  }

  private async activeGeneration(tx: Prisma.TransactionClient): Promise<number> {
    const [authority] = await tx.$queryRaw<Array<{ generation: number; state: string }>>`
      SELECT generation, state FROM ai_runtime_authorities WHERE id = 'ai' FOR SHARE
    `;
    if (!authority || authority.state !== 'ACTIVE' || !Number.isSafeInteger(authority.generation)) throw operatorError('UNAVAILABLE', 503);
    return authority.generation;
  }

  private metadataExpiry(task: LearningOperatorTask, now: Date) {
    if (this.policy.metadataTtlMs > 0) return new Date(now.getTime() + this.policy.metadataTtlMs);
    const retentionMs = this.policy.metadataTtlMs || Math.max(0, task.metadataExpiresAt.getTime() - task.expiresAt.getTime());
    return new Date(Math.max(task.metadataExpiresAt.getTime(), now.getTime() + retentionMs));
  }

  private assertLearner(actor: TaskActor) {
    if (!actor.userId) throw operatorError('UNAUTHENTICATED', 401);
  }

  private async assertAdmission(actor: TaskActor, taskInput: import('@lms/types').StartOperatorTaskInput) {
    await this.refreshRuntimePolicy(actor);
    const requiresProvider = this.requiresProviderForStart(taskInput);
    if (browserLiveSession()?.allows(actor.userId, undefined, 'OPERATOR') === false) throw operatorError('UNAVAILABLE', 503);
    if (developmentSession()?.allows(actor.userId, undefined, 'OPERATOR') === false) throw operatorError('UNAVAILABLE', 503);
    if (!this.policy.enabled || !isAgentPolicyEnabled(this.policy)) throw operatorError('UNAVAILABLE', 503);
    const evaluation = this.policy.evaluationProfile;
    if (requiresProvider && this.policy.providerEnabled === false && evaluation?.mode !== 'DETERMINISTIC') throw operatorError('UNAVAILABLE', 503);
    if (evaluation && (evaluation.profileVersion !== this.policy.profileVersion || !evaluation.batchId.trim()
      || !Number.isFinite(evaluation.batchStartDay.getTime())
      || evaluation.mode === 'AI_WORKFLOW' && !this.policy.providerEnabled)) throw operatorError('UNAVAILABLE', 503);
  }

  private requiresProviderForStart(taskInput: import('@lms/types').StartOperatorTaskInput) {
    if (taskInput.kind === 'GOAL_TO_SKILLS' && !taskInput.append) return true;
    // Owner admission binds every additional native operation before the task is created.
    if (!this.policy.allowApply) throw operatorError('OUTSIDE_SCOPE', 403);
    return taskInput.kind === 'EDIT_OWNED_ROADMAP' && 'goal' in taskInput;
  }

  async assertStartAvailable(actor: TaskActor, input: unknown) {
    const parsed = startOperatorTaskInputSchema.safeParse(input);
    if (!parsed.success) throw operatorError('INVALID_INPUT', 400);
    this.assertLearner(actor);
    const taskInput = parsed.data;
    const taskId = deriveAgentTaskId(actor.userId, taskInput.requestId);
    const prior = await this.prisma.learningOperatorTask.findUnique({
      where: { ownerId_requestId: { ownerId: actor.userId, requestId: taskInput.requestId } },
      select: { id: true, requestHash: true },
    });
    if (prior) {
      if (prior.id !== taskId || prior.requestHash !== operatorRequestHash(taskInput)) throw operatorError('REQUEST_MISMATCH');
      return;
    }
    await this.assertAdmission(actor, taskInput);
    await this.assertBackupConsent(taskInput);
    if (taskInput.kind === 'GOAL_TO_SKILLS' && !taskInput.append) await this.assertCapacityAvailable(taskInput.backupConsent);
    if (taskInput.kind === 'EDIT_OWNED_ROADMAP' && 'goal' in taskInput) await this.assertCapacityAvailable();
  }

  async assertAdmissionInTransaction(
    tx: Prisma.TransactionClient,
    actor: TaskActor,
    taskInput: import('@lms/types').StartOperatorTaskInput,
    actorCapacityScope: Prisma.Sql = Prisma.empty,
    now = new Date(),
  ): Promise<{ writerGeneration: number }> {
    const evaluation = this.policy.evaluationProfile;
    const writerGeneration = await this.activeGeneration(tx);
    if (!await readBackgroundTransportLane(tx)) throw operatorError('UNAVAILABLE', 503);
    await this.assertAdmission(actor, taskInput);
    if (taskInput.kind === 'GOAL_TO_SKILLS' && this.policy.fixtureTextHashes
      && !this.policy.fixtureTextHashes.includes(serviceBodyHash(taskInput.goal))) throw operatorError('OUTSIDE_SCOPE', 403);
    if (taskInput.kind === 'GOAL_TO_SKILLS' && taskInput.consent.profileVersion !== this.policy.profileVersion) throw operatorError('CONSENT_STALE');
    if (taskInput.kind === 'GOAL_TO_SKILLS' && this.policy.providerEnabled === false && evaluation?.mode === 'DETERMINISTIC'
      && taskInput.consent.termsVersion !== this.policy.version) throw operatorError('CONSENT_STALE');
    if (taskInput.kind === 'EDIT_OWNED_ROADMAP'
      && (taskInput.consent.profileVersion !== this.policy.profileVersion
        || taskInput.consent.termsVersion !== (this.policy.providerEnabled ? this.policy.provider?.termsVersion : this.policy.version))) {
      throw operatorError('CONSENT_STALE');
    }
    const [admissionCounts] = await tx.$queryRaw<Array<{ globalTasks: number; globalTurns: number; actorTasks: number; actorTurns: number }>>`
      SELECT
        (SELECT count(*)::int FROM learning_operator_tasks WHERE status IN (${Prisma.join(LIVE_OPERATOR_STATUSES)}) ) AS "globalTasks",
        (SELECT count(*)::int FROM learning_companion_turns WHERE status IN (${Prisma.join(['QUEUED', 'RUNNING'])}) ) AS "globalTurns",
        (SELECT count(*)::int FROM learning_operator_tasks WHERE "ownerId" = ${actor.userId} AND status IN (${Prisma.join(LIVE_OPERATOR_STATUSES)}) ${actorCapacityScope}) AS "actorTasks",
        (SELECT count(*)::int FROM learning_companion_turns WHERE "ownerId" = ${actor.userId} AND status IN (${Prisma.join(['QUEUED', 'RUNNING'])}) ) AS "actorTurns"
    `;
    if (!admissionCounts || admissionCounts.globalTasks + admissionCounts.globalTurns >= this.policy.maxLiveTasks
      || admissionCounts.actorTasks + admissionCounts.actorTurns >= this.policy.maxActorTasks) throw operatorError('BUSY', 429);
    const uncertainWrite = await tx.learningOperatorOperation.findFirst({ where: { ownerId: actor.userId, status: { in: ['UNKNOWN', 'APPLYING'] } }, select: { id: true } });
    const unverifiedCommit = await tx.learningOperatorTask.findFirst({ where: { ownerId: actor.userId, status: 'PARTIAL', currentOperationId: { not: null } },
      select: { currentOperationId: true } });
    const committedUnverified = unverifiedCommit?.currentOperationId
      ? await tx.learningOperatorOperation.findFirst({ where: { id: unverifiedCommit.currentOperationId, ownerId: actor.userId, status: 'COMMITTED' }, select: { id: true } }) : null;
    if (uncertainWrite || committedUnverified) throw operatorError('UNKNOWN_OUTCOME');
    return { writerGeneration };
  }

  async start(actor: TaskActor, input: unknown,
    binding: CompanionTaskBinding | undefined, rawAdmission: OwnerAdmission, preparedRequestHash?: string) {
    const parsed = startOperatorTaskInputSchema.safeParse(input);
    if (!parsed.success) throw operatorError('INVALID_INPUT', 400);
    this.assertLearner(actor);
    const taskInput = parsed.data;
    const hash = preparedRequestHash ?? operatorRequestHash(taskInput);
    await this.assertBackupConsent(taskInput);
    if (!/^[a-f0-9]{64}$/u.test(hash)) throw operatorError('INVALID_INPUT', 400);
    const admission = ownerAdmissionSchema.parse(rawAdmission);
    const expectedTaskId = deriveAgentTaskId(actor.userId, taskInput.requestId);
    const traceId = safeTraceId(actor.traceId) ?? 'unknown';
    const compositionChild = trustedCompositionChild(binding?.compositionChild);
    if (compositionChild && (!binding || compositionChild.parentTurnId !== binding.turnId)) throw operatorError('REQUEST_MISMATCH');
    if (admission.status !== 'QUEUED' || admission.taskId !== expectedTaskId || admission.requestId !== taskInput.requestId
      || Date.parse(admission.expiresAt) <= Date.now()) throw operatorError('REQUEST_MISMATCH');
    const appendTarget = taskInput.kind === 'GOAL_TO_SKILLS' ? taskInput.append?.planId : undefined;
    if (appendTarget ? admission.nativeOperation !== 'APPEND' || admission.targetPlanId !== appendTarget
      : admission.nativeOperation === 'APPEND' || admission.targetPlanId !== undefined) throw operatorError('REQUEST_MISMATCH');
    if (taskInput.kind === 'EDIT_OWNED_ROADMAP' && (!admission.operations
      || serviceBodyHash(admission.operations) !== serviceBodyHash(taskInput.operations)
      || 'recipe' in taskInput && !admission.operations.includes(taskInput.recipe.mode))) throw operatorError('OUTSIDE_SCOPE', 403);
    if (taskInput.kind !== 'EDIT_OWNED_ROADMAP' && admission.operations !== undefined) throw operatorError('REQUEST_MISMATCH');
    const isBoundEdit = taskInput.kind === 'EDIT_OWNED_ROADMAP' && 'recipe' in taskInput;
    if (binding && taskInput.kind !== 'GOAL_TO_SKILLS' && !isBoundEdit) throw operatorError('INVALID_INPUT', 400);
    const goal = taskInput.kind === 'GOAL_TO_SKILLS' ? taskInput.goal : undefined;
    const editIntent = taskInput.kind === 'EDIT_OWNED_ROADMAP' ? parseOperatorEditIntentInput(taskInput) : undefined;
    const storedInput = taskInput.kind === 'GOAL_TO_SKILLS'
      ? { ...taskInput, goal: maskOperatorGoal(taskInput.goal) }
      : editIntent ? { ...taskInput, goal: maskOperatorGoal(editIntent.goal) } : taskInput;
    const evaluation = this.policy.evaluationProfile;
    let enqueued = false;
    const result = await this.prisma.$transaction(async tx => {
      await operatorAdmissionLock(tx);
      const prior = await tx.learningOperatorTask.findUnique({ where: { ownerId_requestId: { ownerId: actor.userId, requestId: taskInput.requestId } } });
      if (prior) {
        const priorPayload = prior.payload && typeof prior.payload === 'object' && !Array.isArray(prior.payload) ? prior.payload as Record<string, unknown> : null;
        if (prior.ownerId !== actor.userId || prior.requestHash !== hash || binding && (prior.kind !== taskInput.kind
          || taskInput.kind === 'GOAL_TO_SKILLS' && (!goal || priorPayload?.goal !== goal && priorPayload?.goal !== maskOperatorGoal(goal))
          || isBoundEdit && serviceBodyHash(priorPayload?.recipe ?? null) !== serviceBodyHash(taskInput.recipe))
          || prior.id !== admission.taskId) throw operatorError('REQUEST_MISMATCH');
        const priorControls = prior.controls && typeof prior.controls === 'object' && !Array.isArray(prior.controls) ? prior.controls as Record<string, unknown> : {};
        if (priorControls.ownerControlEpoch !== admission.controlEpoch
          || serviceBodyHash(priorControls.compositionChild ?? null) !== serviceBodyHash(compositionChild ?? null)
          || taskInput.kind === 'EDIT_OWNED_ROADMAP'
            && serviceBodyHash(priorControls.ownerEditOperations ?? null) !== serviceBodyHash(admission.operations)) throw operatorError('REQUEST_MISMATCH');
        return prior;
      }
      const now = new Date();
      if (binding) {
        if (taskInput.kind !== 'GOAL_TO_SKILLS' && !isBoundEdit) throw operatorError('INVALID_INPUT', 400);
        await tx.$queryRaw`SELECT id FROM learning_companion_conversations WHERE id = ${binding.conversationId} FOR UPDATE`;
        const conversation = await tx.learningCompanionConversation.findUnique({ where: { id: binding.conversationId } });
        if (!conversation || conversation.ownerId !== actor.userId || conversation.status !== 'ACTIVE' || conversation.payloadExpiresAt <= now) {
          throw operatorError('NOT_FOUND', 404);
        }
        const turn = await tx.learningCompanionTurn.findFirst({ where: { id: binding.turnId, conversationId: binding.conversationId, ownerId: actor.userId } });
        const payload = turn?.input && typeof turn.input === 'object' && !Array.isArray(turn.input) ? turn.input as Record<string, unknown> : null;
        const action = payload?.actionBinding && typeof payload.actionBinding === 'object' && !Array.isArray(payload.actionBinding)
          ? payload.actionBinding as Record<string, unknown> : null;
        const bindingMatches = isBoundEdit
          ? action?.kind === 'EDIT_OWNED_ROADMAP' && serviceBodyHash(action.recipe ?? null) === serviceBodyHash(taskInput.recipe)
          : taskInput.kind === 'GOAL_TO_SKILLS' && action?.goal === maskOperatorGoal(taskInput.goal) && payload?.goal === maskOperatorGoal(taskInput.goal);
        if (!turn || turn.status !== 'COMPLETED' || turn.payloadExpiresAt <= now || payload?.kind !== 'ACTION_HANDOFF'
          || action?.phase !== 'PREPARED' || action.requestHash !== binding.requestHash || action.operatorRequestId !== taskInput.requestId
          || !bindingMatches) throw operatorError('NOT_FOUND', 404);
      }
      const browser = browserLiveSession();
      const devSession = developmentSession();
      // Scoped runs leave historical tasks and their uncertainty evidence intact.
      if (!isAiQualificationRuntime() && !browser) {
      // Expiry is fenced before admission, never by GET. Payload expiry is independent.
      const expired = await tx.learningOperatorTask.findMany({ where: { status: { in: LIVE_OPERATOR_STATUSES }, expiresAt: { lte: now } }, take: this.policy.maxLiveTasks });
      for (const candidate of expired) {
        const task = await lockOperatorTask(tx, candidate.id);
        if (!isLiveOperatorStatus(task.status) || task.expiresAt > now) continue;
        const op = task.currentOperationId ? await tx.learningOperatorOperation.findUnique({ where: { id: task.currentOperationId } }) : null;
        const checkpoint = task.checkpoint && typeof task.checkpoint === 'object' && !Array.isArray(task.checkpoint)
          ? task.checkpoint as Record<string, unknown> : undefined;
        const unresolvedAttempt = await tx.learningOperatorUsageAttempt.findFirst({
          where: { taskId: task.id, status: { in: ['PENDING', 'UNKNOWN'] }, requestId: { notIn: retainedInferenceSources(task) } }, select: { id: true },
        });
        const unresolvedDispatch = Boolean(unresolvedAttempt) || typeof checkpoint?.pendingAiRequestId === 'string'
          || checkpoint?.pendingOwnerPrepare !== undefined || ['CONFIRMED', 'APPLYING', 'UNKNOWN'].includes(op?.status ?? '');
        if (op?.status === 'COMMITTED') {
          await tx.learningOperatorTask.update({ where: { id: task.id }, data: { status: 'PARTIAL', outcome: operatorJson(op.status === 'COMMITTED'
            ? { status: 'APPLIED_UNVERIFIED', planId: op.planId } : { reason: 'UNKNOWN_OUTCOME' }),
            leaseToken: { increment: 1 }, workerSlot: null, leaseUntil: null, segmentStartedAt: null, metadataExpiresAt: this.metadataExpiry(task, now) } });
          continue;
        }
        if (!unresolvedDispatch && task.currentOperationId) await tx.learningOperatorOperation.updateMany({ where: { id: task.currentOperationId, status: { in: REVOCABLE_OPERATION_STATUSES } }, data: { status: 'REVOKED' } });
        await tx.learningOperatorTask.update({ where: { id: task.id }, data: { status: unresolvedDispatch ? 'UNKNOWN' : 'EXPIRED',
          ...(unresolvedDispatch ? { outcome: operatorJson({ reason: 'UNKNOWN_OUTCOME' }) } : {}), leaseToken: { increment: 1 }, workerSlot: null,
          leaseUntil: null, segmentStartedAt: null, metadataExpiresAt: this.metadataExpiry(task, now) } });
      }
      }
      // A parked task from before this session cannot be resumed by its worker or controls.
      // Keep it in the global bound and count any historical work still holding an execution slot.
      const parkedBeforeMs = browser?.startsAt ?? devSession?.startsAt;
      const actorCapacityScope = parkedBeforeMs !== undefined ? Prisma.sql`AND NOT ("acceptedAt" < ${new Date(parkedBeforeMs)}
        AND status IN ('WAITING_INPUT', 'WAITING_CONFIRMATION') AND "workerSlot" IS NULL AND "leaseUntil" IS NULL)` : Prisma.empty;
      const { writerGeneration } = await this.assertAdmissionInTransaction(tx, actor, taskInput, actorCapacityScope, now);
      if (taskInput.kind === 'ARCHIVE_CREATED_PLAN') {
        const source = await tx.learningOperatorTask.findFirst({ where: { id: taskInput.sourceTaskId, ownerId: actor.userId } });
        const op = source?.currentOperationId ? await tx.learningOperatorOperation.findUnique({ where: { id: source.currentOperationId } }) : null;
        if (!op?.proof || op.kind !== 'GOAL_TO_SKILLS' || op.status !== 'COMMITTED') throw operatorError('NOT_FOUND', 404);
      }
      const ownerExpiry = Date.parse(admission.expiresAt);
      const task = await tx.learningOperatorTask.create({ data: {
        id: admission.taskId, ownerId: actor.userId, requestId: taskInput.requestId, requestHash: hash, kind: taskInput.kind,
        writerGeneration, backgroundRevision: 1,
        controls: operatorJson({ ownerControlEpoch: admission.controlEpoch, ownerAdmissionExpiresAt: admission.expiresAt, traceId,
          ...(admission.operations ? { ownerEditOperations: admission.operations } : {}), ...(compositionChild ? { compositionChild } : {}) }),
        payload: operatorJson(storedInput), policyVersion: this.policy.version, manifestVersion: this.policy.manifestVersion,
        profileVersion: this.policy.profileVersion, consentVersion: taskInput.kind === 'GOAL_TO_SKILLS' || taskInput.kind === 'EDIT_OWNED_ROADMAP'
          ? taskInput.consent.termsVersion : this.policy.version,
        executionMode: taskInput.kind === 'EDIT_OWNED_ROADMAP' ? 'OPERATOR' : evaluation?.mode ?? 'OPERATOR', evalBatchId: evaluation?.batchId ?? null,
        evalBatchStartDay: evaluation?.batchStartDay ?? null,
        expiresAt: new Date(Math.min(now.getTime() + this.policy.taskTtlMs, ownerExpiry)), workingExpiresAt: new Date(now.getTime() + this.policy.workingTtlMs),
        metadataExpiresAt: new Date(now.getTime() + this.policy.taskTtlMs + this.policy.metadataTtlMs),
      } });
      await enqueueBackgroundJob(tx, { kind: 'RUN_OPERATOR', targetId: task.id, targetRevision: task.backgroundRevision,
        writerGeneration: task.writerGeneration, profileVersion: task.profileVersion, expiresAt: task.expiresAt.toISOString(),
        traceId, causationId: task.requestId });
      enqueued = true;
      return task;
    }, { timeout: 15_000 });
    if (enqueued) this.emitJobEnqueued();
    return result;
  }

  async get(actor: TaskActor, id: string) {
    const task = await this.prisma.learningOperatorTask.findFirst({ where: { id, ownerId: actor.userId } });
    if (!task) throw operatorError('NOT_FOUND', 404);
    return task;
  }

  async listActive(actor: TaskActor, cursor?: string) {
    this.assertLearner(actor);
    const after = parseOperatorTaskCursor(cursor);
    const rows = await this.prisma.learningOperatorTask.findMany({
      where: {
        ownerId: actor.userId,
        status: { in: DISCOVERABLE_OPERATOR_STATUSES },
        ...(after ? { OR: [
          { acceptedAt: { lt: new Date(after.acceptedAt) } },
          { acceptedAt: new Date(after.acceptedAt), id: { lt: after.id } },
        ] } : {}),
      },
      orderBy: [{ acceptedAt: 'desc' }, { id: 'desc' }],
      take: OPERATOR_TASK_PAGE_SIZE + 1,
      select: { id: true, kind: true, status: true, taskRevision: true, acceptedAt: true, updatedAt: true, expiresAt: true },
    });
    const hasMore = rows.length > OPERATOR_TASK_PAGE_SIZE;
    const page = rows.slice(0, OPERATOR_TASK_PAGE_SIZE);
    return {
      items: page.map(row => ({ taskId: row.id, kind: row.kind, status: row.status, revision: row.taskRevision,
        acceptedAt: row.acceptedAt.toISOString(), updatedAt: row.updatedAt.toISOString(), expiresAt: row.expiresAt.toISOString() })),
      ...(hasMore ? { nextCursor: encodeOperatorTaskCursor(page[page.length - 1]!) } : {}),
    };
  }

  async getByRequestId(actor: TaskActor, requestId: string) {
    const task = await this.prisma.learningOperatorTask.findUnique({ where: { ownerId_requestId: { ownerId: actor.userId, requestId } } });
    if (!task) throw operatorError('NOT_FOUND', 404);
    return task;
  }

  async getCompositionUsage(actor: TaskActor, taskId: string, parentTurnId: string): Promise<CompositionChildUsageV1> {
    const task = await this.get(actor, taskId);
    const controls = task.controls && typeof task.controls === 'object' && !Array.isArray(task.controls)
      ? task.controls as Record<string, unknown> : {};
    const compositionChild = trustedCompositionChild(controls.compositionChild);
    if (!compositionChild || compositionChild.parentTurnId !== parentTurnId) throw operatorError('NOT_FOUND', 404);
    const checkpoint = task.checkpoint && typeof task.checkpoint === 'object' && !Array.isArray(task.checkpoint)
      ? task.checkpoint as Record<string, unknown> : {};
    const taskHash = createHash('sha256').update(task.id).digest('hex');
    const actorHash = createHash('sha256').update(actor.userId).digest('hex');
    const requests = await this.prisma.aiProviderRequest.findMany({
      where: { callerService: 'ai-service', capability: 'operator-decision',
        ownerResourceRef: { startsWith: `OPERATOR_TASK:${taskHash}:`, endsWith: `:actor-${actorHash}` } },
      select: { attempts: { select: { attemptId: true, phase: true, dispatchState: true }, orderBy: { attemptNumber: 'asc' } } },
    });
    const now = Date.now();
    const elapsed = task.segmentStartedAt ? Math.max(0, now - task.segmentStartedAt.getTime()) : 0;
    const activeMs = Math.min(120_000, task.activeUsedMs + elapsed);
    return {
      taskId: task.id, parentTurnId, stepId: compositionChild.stepId, compositionRevision: compositionChild.compositionRevision,
      used: { generationSlots: task.decisionCount, readSlots: Number.isSafeInteger(checkpoint.ownerReadSlotsReserved)
        ? Number(checkpoint.ownerReadSlotsReserved) : 0, toolSlots: task.toolCount, activeMs },
      attempts: requests.flatMap(request => request.attempts.map(attempt => ({ ...attempt,
        ref: `${attempt.attemptId}:${attempt.phase}:${attempt.dispatchState}` }))),
    };
  }

  async claim(taskId?: string, backgroundJob?: AiBackgroundJob, scopedQualification = false): Promise<OperatorLease | null> {
    await this.refreshRuntimePolicy();
    if (scopedQualification && !backgroundJob) return null;
    if (!this.policy.enabled) return null;
    if (backgroundJob && (backgroundJob.kind !== 'RUN_OPERATOR' || backgroundJob.targetId !== taskId)) return null;
    return this.prisma.$transaction(async tx => {
      await operatorAdmissionLock(tx);
      const writerGeneration = await this.activeGeneration(tx);
      const lane = await readBackgroundTransportLane(tx);
      if (!allowsBackgroundClaim(lane, backgroundJob !== undefined)) return null;
      const exactJob = backgroundJob !== undefined;
      const now = new Date();
      const expired = exactJob ? [] : await tx.learningOperatorTask.findMany({ where: { writerGeneration, status: { in: LIVE_OPERATOR_STATUSES },
        ...(taskId ? { id: taskId } : {}), expiresAt: { lte: now } }, take: this.policy.maxLiveTasks });
      for (const candidate of expired) {
        const task = await lockOperatorTask(tx, candidate.id);
        if (!isLiveOperatorStatus(task.status) || task.expiresAt > now) continue;
        const op = task.currentOperationId ? await tx.learningOperatorOperation.findUnique({ where: { id: task.currentOperationId } }) : null;
        const checkpoint = task.checkpoint && typeof task.checkpoint === 'object' && !Array.isArray(task.checkpoint)
          ? task.checkpoint as Record<string, unknown> : undefined;
        const unresolvedAttempt = await tx.learningOperatorUsageAttempt.findFirst({
          where: { taskId: task.id, status: { in: ['PENDING', 'UNKNOWN'] }, requestId: { notIn: retainedInferenceSources(task) } }, select: { id: true },
        });
        const unresolvedDispatch = Boolean(unresolvedAttempt) || typeof checkpoint?.pendingAiRequestId === 'string'
          || checkpoint?.pendingOwnerPrepare !== undefined || ['CONFIRMED', 'APPLYING', 'UNKNOWN'].includes(op?.status ?? '');
        if (op?.status === 'COMMITTED') {
          await tx.learningOperatorTask.update({ where: { id: task.id }, data: { status: 'PARTIAL', outcome: operatorJson({
            status: 'APPLIED_UNVERIFIED', planId: op.planId }), leaseToken: { increment: 1 }, workerSlot: null,
            leaseUntil: null, segmentStartedAt: null, metadataExpiresAt: this.metadataExpiry(task, now) } });
          continue;
        }
        if (!unresolvedDispatch && task.currentOperationId) await tx.learningOperatorOperation.updateMany({ where: { id: task.currentOperationId, status: { in: REVOCABLE_OPERATION_STATUSES } }, data: { status: 'REVOKED' } });
        await tx.learningOperatorTask.update({ where: { id: task.id }, data: { status: unresolvedDispatch ? 'UNKNOWN' : 'EXPIRED',
          ...(unresolvedDispatch ? { outcome: operatorJson({ reason: 'UNKNOWN_OUTCOME' }) } : {}), leaseToken: { increment: 1 }, workerSlot: null,
          leaseUntil: null, segmentStartedAt: null, metadataExpiresAt: this.metadataExpiry(task, now) } });
      }
        const stale = exactJob ? [] : await tx.learningOperatorTask.findMany({ where: { writerGeneration, ...(taskId ? { id: taskId } : {}),
          workerSlot: { not: null }, leaseUntil: { lte: now } }, take: 2 });
      for (const candidate of stale) {
        const task = await lockOperatorTask(tx, candidate.id);
        if (!task.workerSlot || !task.leaseUntil || task.leaseUntil > now) continue;
        const elapsed = task.segmentStartedAt
          ? Math.max(0, Math.min(now.getTime(), task.leaseUntil.getTime()) - task.segmentStartedAt.getTime()) : 0;
        const activeUsedMs = Math.min(this.policy.maxActiveMs, task.activeUsedMs + elapsed);
        const exhausted = activeUsedMs >= this.policy.maxActiveMs || !task.currentOperationId && (task.decisionCount >= this.policy.maxCalls || task.toolCount >= this.policy.maxTools);
        const unresolvedAttempt = await tx.learningOperatorUsageAttempt.findFirst({
          where: { taskId: task.id, status: { in: ['PENDING', 'UNKNOWN'] }, requestId: { notIn: retainedInferenceSources(task) } }, select: { id: true, status: true },
        });
        const op = task.currentOperationId ? await tx.learningOperatorOperation.findUnique({ where: { id: task.currentOperationId } }) : null;
        const committed = op?.status === 'COMMITTED';
        const writeUncertain = op?.status === 'APPLYING' || op?.status === 'UNKNOWN'
          || op?.status === 'CONFIRMED' && (exhausted || task.expiresAt <= now);
        const checkpoint = task.checkpoint && typeof task.checkpoint === 'object' && !Array.isArray(task.checkpoint)
          ? task.checkpoint as Record<string, unknown> : undefined;
        const unresolvedCheckpoint = typeof checkpoint?.pendingAiRequestId === 'string' || checkpoint?.pendingOwnerPrepare !== undefined;
        const uncertain = !committed && (Boolean(unresolvedAttempt) || unresolvedCheckpoint || writeUncertain);
        const terminal = task.expiresAt <= now || (exhausted && !committed) || uncertain;
        if (terminal && task.currentOperationId) await tx.learningOperatorOperation.updateMany({ where: { id: task.currentOperationId, status: 'DRAFT' }, data: { status: 'REVOKED' } });
        await tx.learningOperatorTask.update({ where: { id: task.id }, data: { workerSlot: null, leaseUntil: null,
          leaseToken: { increment: 1 }, activeUsedMs, segmentStartedAt: null,
          status: committed ? 'VERIFYING' : uncertain ? 'UNKNOWN' : task.expiresAt <= now ? 'EXPIRED' : exhausted ? 'FAILED' : task.currentOperationId ? 'VERIFYING' : 'QUEUED',
          ...(terminal ? { metadataExpiresAt: this.metadataExpiry(task, now) } : {}),
          ...(committed ? { outcome: operatorJson({ status: 'APPLIED_UNVERIFIED', planId: op?.planId }) }
            : uncertain ? { outcome: operatorJson({ reason: 'UNKNOWN_OUTCOME' }) }
            : exhausted && task.expiresAt > now ? { outcome: operatorJson({ reason: 'QUOTA_EXCEEDED' }) } : {}) } });
        if (!committed && !uncertain && task.expiresAt > now && exhausted) recordAiTaskTerminal('failed');
      }
        const staleTurns = taskId || exactJob ? [] : await tx.learningCompanionTurn.findMany({ where: { writerGeneration,
          workerSlot: { not: null }, leaseUntil: { lte: now } }, take: 2 });
      for (const candidate of staleTurns) {
        const turn = await lockCompanionTurn(tx, candidate.id);
        if (!turn.workerSlot || !turn.leaseUntil || turn.leaseUntil > now) continue;
        const expired = turn.payloadExpiresAt <= now;
        const journal = turn.usageJournal && typeof turn.usageJournal === 'object' && !Array.isArray(turn.usageJournal)
          ? turn.usageJournal as Record<string, unknown> : undefined;
        const uncertain = turn.dispatchState !== 'NOT_SENT' || readCompanionRecoveryLocator(turn.usageJournal) !== undefined
          || journal !== undefined && Object.hasOwn(journal, 'recoveryLocator');
        const parent = uncertain && !expired ? await tx.learningCompanionConversation.findUnique({ where: { id: turn.conversationId }, select: { status: true } }) : null;
        const result = turn.result && typeof turn.result === 'object' && !Array.isArray(turn.result)
          ? turn.result as Record<string, unknown> : undefined;
        const readCheckpoint = parent?.status === 'ACTIVE' && result?.readCheckpoint
          && typeof result.readCheckpoint === 'object' && !Array.isArray(result.readCheckpoint) ? result.readCheckpoint : undefined;
        await tx.learningCompanionTurn.update({ where: { id: turn.id }, data: {
          status: expired ? uncertain ? 'UNKNOWN' : 'CANCELLED' : uncertain ? 'UNKNOWN' : 'QUEUED',
          ...(expired || uncertain ? { input: Prisma.DbNull, result: readCheckpoint ? operatorJson({ readCheckpoint }) : Prisma.DbNull,
            cancelReceipt: Prisma.DbNull } : {}),
          ...(expired && !uncertain ? { reason: 'EXPIRED' } : {}),
          ...(uncertain ? { reason: 'UNKNOWN_OUTCOME' } : {}),
          ...(uncertain ? { dispatchState: 'UNKNOWN', ...(journal ? { usageJournal: operatorJson({ ...journal, phase: 'UNKNOWN' }) } : {}) } : {}),
          workerSlot: null, leaseUntil: null, leaseToken: { increment: 1 }, revision: { increment: 1 },
        } });
      }
      const authorityCap = await tx.aiRuntimeAuthority?.findUnique?.({
        where: { id: 'ai' },
        select: { capacityPolicy: true, capacityRevision: true },
      });
      const capacityPolicy = loadAuthorityCapacityPolicy(authorityCap);
      const interactiveSlots = authorityCap
        ? capacityPolicy.interactiveReservedSlots
        : this.policy.maxSlots;
      const busy = await tx.learningOperatorTask.findMany({ where: { writerGeneration, workerSlot: { not: null } },
          select: { workerSlot: true, ownerId: true } });
      const busyTurns = await tx.learningCompanionTurn.findMany({ where: { writerGeneration, workerSlot: { not: null } },
          select: { workerSlot: true, ownerId: true } });
      const preliminarySlot = Array.from({ length: interactiveSlots }, (_, i) => i + 1)
        .find(i => !busy.some(t => t.workerSlot === i) && !busyTurns.some(t => t.workerSlot === i));
      if (!preliminarySlot) return null;
      const busyOwnerIds = [...new Set([...busy.map(t => t.ownerId), ...busyTurns.map(t => t.ownerId)])];
        const task = await tx.learningOperatorTask.findFirst({ where: { writerGeneration, workerSlot: null, expiresAt: { gt: now },
        ...(scopedQualification ? { id: taskId } : {}),
        ...(busyOwnerIds.length ? { ownerId: { notIn: busyOwnerIds } } : {}),
        status: { in: ['QUEUED', 'APPLY_QUEUED', 'VERIFYING'] } },
        orderBy: [{ acceptedAt: 'asc' }, { id: 'asc' }] });
      if (!task) return null;
      const slot = authorityCap
        ? await allocateExecutionSlot(tx, {
            lane: 'INTERACTIVE',
            ownerId: task.ownerId,
            targetId: task.id,
            policy: { ...capacityPolicy, interactiveReservedSlots: interactiveSlots },
            now,
          })
        : preliminarySlot;
      if (!slot) return null;
        const turn = scopedQualification ? null : await tx.learningCompanionTurn.findFirst({ where: { writerGeneration, workerSlot: null, status: 'QUEUED', payloadExpiresAt: { gt: now } },
        orderBy: [{ acceptedAt: 'asc' }, { id: 'asc' }], select: { id: true, ownerId: true, acceptedAt: true } });
      if (turn && (turn.acceptedAt < task.acceptedAt || turn.acceptedAt.getTime() === task.acceptedAt.getTime() && turn.id.localeCompare(task.id) < 0)) return null;
      if (taskId && (task.id !== taskId || backgroundJob && (task.backgroundRevision !== backgroundJob.targetRevision
        || task.writerGeneration !== backgroundJob.writerGeneration || task.profileVersion !== backgroundJob.profileVersion
        || Date.parse(backgroundJob.expiresAt) <= now.getTime()))) return null;
        if (backgroundJob) {
          const outbox = await lockBackgroundJob(tx, backgroundJob);
          if (!outbox || !['PENDING', 'DELIVERED', 'RETRY_WAIT', 'CLAIMED'].includes(outbox.deliveryState ?? '')) return null;
        }
        const claimed = await tx.learningOperatorTask.updateMany({ where: { id: task.id, ownerId: task.ownerId, writerGeneration,
          leaseToken: task.leaseToken, workerSlot: null }, data: {
        status: task.status === 'QUEUED' ? 'RUNNING' : task.status, workerSlot: slot, leaseToken: { increment: 1 },
        segmentStartedAt: now, heartbeatAt: now, leaseUntil: new Date(now.getTime() + this.policy.leaseMs),
        } });
        if (!claimed.count) return null;
        const row = await tx.learningOperatorTask.findUniqueOrThrow({ where: { id: task.id } });
        if (backgroundJob && !await bindBackgroundJob(tx, backgroundJob, row.leaseToken)) {
          await tx.learningOperatorTask.updateMany({ where: { id: row.id, writerGeneration, leaseToken: row.leaseToken, workerSlot: slot },
            data: { status: task.status, workerSlot: null, leaseToken: { increment: 1 }, leaseUntil: null, segmentStartedAt: null } });
          return null;
        }
        const controls = row.controls && typeof row.controls === 'object' && !Array.isArray(row.controls)
          ? row.controls as Record<string, unknown> : {};
        return { taskId: row.id, ownerId: row.ownerId, leaseToken: row.leaseToken, workerSlot: slot, writerGeneration,
          executionMode: row.executionMode, ...(safeTraceId(controls.traceId) ? { traceId: safeTraceId(controls.traceId) } : {}) };
    }, { maxWait: 10_000, timeout: 20_000 });
  }

  async updateLease(lease: OperatorLease, data: Prisma.LearningOperatorTaskUpdateInput, release = false, timeoutMs = 5_000) {
    return this.prisma.$transaction(async tx => {
      if (release) await operatorAdmissionLock(tx);
      const writerGeneration = await this.activeGeneration(tx);
      const task = await lockOperatorTask(tx, lease.taskId);
      if (task.writerGeneration !== writerGeneration || lease.writerGeneration !== writerGeneration) throw operatorError('STALE_TASK');
      const now = new Date(); assertOperatorLease(task, lease, now);
      const currentCheckpoint = task.checkpoint && typeof task.checkpoint === 'object' && !Array.isArray(task.checkpoint)
        ? task.checkpoint as Record<string, unknown> : undefined;
      const currentFallbackValue = currentCheckpoint?.inferenceFallback;
      const currentFallback = currentFallbackValue === undefined ? undefined : inferenceFallbackV1Schema.safeParse(currentFallbackValue);
      if (currentFallbackValue !== undefined && !currentFallback?.success) throw operatorError('INTEGRITY_FAILURE', 500);
      const currentFallbackRoot = currentFallback?.success ? currentFallback.data.backupRootRequestId : undefined;
      if (currentFallbackRoot !== lease.inferenceFallbackRootRequestId) throw operatorError('STALE_TASK');
      if (Object.hasOwn(data, 'checkpoint')) {
        const nextCheckpoint = data.checkpoint && typeof data.checkpoint === 'object' && !Array.isArray(data.checkpoint)
          ? data.checkpoint as Record<string, unknown> : undefined;
        const nextFallbackValue = nextCheckpoint?.inferenceFallback;
        const nextFallback = nextFallbackValue === undefined ? undefined : inferenceFallbackV1Schema.safeParse(nextFallbackValue);
        if (nextFallbackValue !== undefined && !nextFallback?.success) throw operatorError('INTEGRITY_FAILURE', 500);
        const nextFallbackRoot = nextFallback?.success ? nextFallback.data.backupRootRequestId : undefined;
        if (nextFallbackRoot !== currentFallbackRoot || nextFallbackRoot !== lease.inferenceFallbackRootRequestId) {
          throw operatorError('STALE_TASK');
        }
      }
      const elapsed = task.segmentStartedAt ? Math.max(0, now.getTime() - task.segmentStartedAt.getTime()) : 0;
      const nextStatus = typeof data.status === 'string' ? data.status : undefined;
      if (nextStatus && TERMINAL_STATUSES.includes(nextStatus) && task.currentOperationId) {
        await tx.learningOperatorOperation.updateMany({ where: { id: task.currentOperationId, status: { in: REVOCABLE_OPERATION_STATUSES } }, data: { status: 'REVOKED' } });
      }
      const updated = await tx.learningOperatorTask.updateMany({ where: { id: task.id, writerGeneration, leaseToken: lease.leaseToken,
        workerSlot: lease.workerSlot, ownerId: lease.ownerId }, data: { ...data,
        ...(nextStatus && TERMINAL_STATUSES.includes(nextStatus) ? { metadataExpiresAt: this.metadataExpiry(task, now) } : {}),
        ...(release ? { workerSlot: null, leaseUntil: null, segmentStartedAt: null, activeUsedMs: Math.min(this.policy.maxActiveMs, task.activeUsedMs + elapsed) }
          : { heartbeatAt: now, leaseUntil: new Date(now.getTime() + this.policy.leaseMs) }) } });
      if (!updated.count) throw operatorError('STALE_TASK');
      return tx.learningOperatorTask.findUniqueOrThrow({ where: { id: task.id } });
    }, { timeout: timeoutMs });
  }

  async deferBackgroundClaim(lease: OperatorLease, job: AiBackgroundJob, reason: string): Promise<boolean> {
    if (job.kind !== 'RUN_OPERATOR' || job.targetId !== lease.taskId) return false;
    return this.prisma.$transaction(async tx => {
      await operatorAdmissionLock(tx);
      const generation = await this.activeGeneration(tx);
      const task = await lockOperatorTask(tx, lease.taskId);
      if (generation !== lease.writerGeneration || task.writerGeneration !== generation || task.leaseToken !== lease.leaseToken
        || task.workerSlot !== lease.workerSlot || !task.leaseUntil || task.leaseUntil <= new Date()
        || task.backgroundRevision !== job.targetRevision || task.profileVersion !== job.profileVersion
        || task.expiresAt <= new Date() || Date.parse(job.expiresAt) <= Date.now()
        || task.status !== 'RUNNING' && task.status !== 'APPLY_QUEUED' && task.status !== 'VERIFYING') return false;
      const outbox = await lockBackgroundJob(tx, job);
      if (!outbox || outbox.deliveryState !== 'CLAIMED' || outbox.boundLeaseToken !== lease.leaseToken
        || outbox.boundWriterGeneration !== generation) return false;
      const released = await tx.learningOperatorTask.updateMany({ where: { id: task.id, writerGeneration: generation,
        leaseToken: lease.leaseToken, workerSlot: lease.workerSlot, backgroundRevision: job.targetRevision,
        profileVersion: job.profileVersion, expiresAt: { gt: new Date() } }, data: {
        status: task.status === 'RUNNING' ? 'QUEUED' : task.status, workerSlot: null, leaseToken: { increment: 1 },
        leaseUntil: null, heartbeatAt: null, segmentStartedAt: null,
      } });
      if (!released.count) return false;
      await tx.aiAgentJobOutbox.update({ where: { id: outbox.id }, data: {
        deliveryState: 'RETRY_WAIT', nextAttemptAt: new Date(Date.now() + 30_000), boundLeaseToken: null,
        boundWriterGeneration: null, lastErrorCode: reason,
      } });
      return true;
    }, { timeout: 15_000 });
  }

  async startBackgroundExecution(lease: OperatorLease, job: AiBackgroundJob): Promise<{ started: boolean; exhausted?: boolean }> {
    if (job.kind !== 'RUN_OPERATOR' || job.targetId !== lease.taskId) return { started: false };
    return this.prisma.$transaction(async tx => {
      await operatorAdmissionLock(tx);
      const generation = await this.activeGeneration(tx);
      const task = await lockOperatorTask(tx, lease.taskId);
      const now = new Date();
      if (generation !== lease.writerGeneration || task.backgroundRevision !== job.targetRevision
        || task.writerGeneration !== job.writerGeneration || task.profileVersion !== job.profileVersion
        || Math.min(task.expiresAt.getTime(), Date.parse(job.expiresAt)) <= now.getTime()) return { started: false };
      assertOperatorLease(task, lease, now);
      const outbox = await lockBackgroundJob(tx, job);
      if (!outbox || outbox.deliveryState !== 'CLAIMED' || outbox.boundLeaseToken !== lease.leaseToken
        || outbox.boundWriterGeneration !== generation) return { started: false };
      if (outbox.executionAttempts >= 3) {
        const checkpoint = typeof task.checkpoint === 'object' && task.checkpoint !== null && !Array.isArray(task.checkpoint)
          ? task.checkpoint as Record<string, unknown> : {};
        const operation = task.currentOperationId
          ? await tx.learningOperatorOperation.findUnique({ where: { id: task.currentOperationId } }) : null;
        const committed = operation?.status === 'COMMITTED' && operation.taskId === task.id && operation.ownerId === task.ownerId;
        const hasUnresolvedDispatch = typeof checkpoint.pendingAiRequestId === 'string'
          || checkpoint.pendingOwnerPrepare !== undefined
          || ['APPLYING', 'UNKNOWN', 'APPLIED_UNVERIFIED'].includes(operation?.status ?? '');
        if (committed && !hasUnresolvedDispatch) {
          const released = await tx.learningOperatorTask.updateMany({ where: { id: task.id, writerGeneration: generation,
            leaseToken: lease.leaseToken, workerSlot: lease.workerSlot, currentOperationId: operation.id, status: task.status }, data: {
            status: 'VERIFYING', outcome: operatorJson({ status: 'APPLIED_UNVERIFIED', planId: operation.planId }),
          } });
          return { started: released.count === 1 };
        }
        const released = await tx.learningOperatorTask.updateMany({ where: { id: task.id, writerGeneration: generation,
          leaseToken: lease.leaseToken, workerSlot: lease.workerSlot }, data: {
          status: hasUnresolvedDispatch ? 'UNKNOWN' : committed ? 'VERIFYING' : 'PARTIAL',
          ...(hasUnresolvedDispatch ? { outcome: operatorJson({ reason: 'UNKNOWN_OUTCOME' }) }
            : !committed ? { outcome: operatorJson({ reason: 'WORKER_ATTEMPTS_EXHAUSTED' }) } : {}), workerSlot: null,
          leaseToken: { increment: 1 }, leaseUntil: null, heartbeatAt: null, segmentStartedAt: null,
          metadataExpiresAt: this.metadataExpiry(task, now),
        } });
        if (!released.count) return { started: false };
        await tx.aiAgentJobOutbox.update({ where: { id: outbox.id }, data: {
          deliveryState: hasUnresolvedDispatch || committed ? 'COMPLETE' : 'DEAD_LETTER',
          boundLeaseToken: null, boundWriterGeneration: null,
          lastErrorCode: hasUnresolvedDispatch ? 'UNKNOWN_OUTCOME' : committed ? 'OWNER_COMMITTED_REQUIRES_READBACK' : 'EXECUTION_ATTEMPTS_EXHAUSTED',
        } });
        return { started: false, exhausted: true };
      }
      await tx.aiAgentJobOutbox.update({ where: { id: outbox.id }, data: { executionAttempts: { increment: 1 } } });
      return { started: true };
    }, { timeout: 15_000 });
  }

  async recordCapabilityRequest(lease: OperatorLease, requestId: string, status: 'PENDING' | 'UNKNOWN' | 'SETTLED' | 'FAILED',
    projection?: { reservedUsdMicros: string; actualUsdMicros: string }) {
    return this.prisma.$transaction(async tx => {
      const writerGeneration = await this.activeGeneration(tx);
      const task = await lockOperatorTask(tx, lease.taskId);
      if (writerGeneration !== lease.writerGeneration || task.writerGeneration !== writerGeneration) throw operatorError('STALE_TASK');
      assertOperatorLease(task, lease);
      let reserved = 0n;
      let actual: bigint | null = null;
      if (projection) {
        if (!/^(0|[1-9][0-9]*)$/u.test(projection.reservedUsdMicros) || !/^(0|[1-9][0-9]*)$/u.test(projection.actualUsdMicros)) {
          throw operatorError('INTEGRITY_FAILURE', 500);
        }
        reserved = BigInt(projection.reservedUsdMicros);
        actual = BigInt(projection.actualUsdMicros);
      }
      const existing = await tx.learningOperatorUsageAttempt.findUnique({ where: { requestId } });
      if (existing && (existing.taskId !== task.id || existing.profileVersion !== task.profileVersion)) throw operatorError('INTEGRITY_FAILURE', 500);
      if (existing && !projection) {
        reserved = existing.reservedUsdMicros;
        actual = existing.actualUsdMicros;
      }
      const attemptNumber = existing?.attemptNumber ?? (await tx.learningOperatorUsageAttempt.count({ where: { taskId: task.id } }) + 1);
      if (existing) {
        await tx.learningOperatorUsageAttempt.update({ where: { requestId }, data: {
          status, reservedUsdMicros: reserved, actualUsdMicros: actual,
          ...(status === 'PENDING' ? {} : { settledAt: new Date() }),
          outcome: status === 'UNKNOWN' ? 'CENTRAL_OUTCOME_UNKNOWN' : status === 'FAILED' ? 'CENTRAL_REQUEST_FAILED' : status === 'SETTLED' ? 'CENTRAL_REQUEST_SETTLED' : null,
        } });
      } else {
        const now = new Date();
        await tx.learningOperatorUsageAttempt.create({ data: {
          taskId: task.id, attemptNumber, requestId,
          profileVersion: task.profileVersion, pricingVersion: 'ai-central-attempts-v1',
          dispatchDay: new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())),
          reservedUsdMicros: reserved, actualUsdMicros: actual, status,
          deadlineAt: new Date(now.getTime() + AI_POLICY.geminiFunctionTimeoutMs),
          ...(status === 'PENDING' ? {} : { settledAt: now }),
          outcome: status === 'UNKNOWN' ? 'CENTRAL_OUTCOME_UNKNOWN' : status === 'FAILED' ? 'CENTRAL_REQUEST_FAILED' : status === 'SETTLED' ? 'CENTRAL_REQUEST_SETTLED' : null,
        } });
      }
      const totals = await tx.learningOperatorUsageAttempt.aggregate({ where: { taskId: task.id }, _sum: { reservedUsdMicros: true, actualUsdMicros: true } });
      const updated = await tx.learningOperatorTask.updateMany({ where: { id: task.id, writerGeneration,
        leaseToken: lease.leaseToken, workerSlot: lease.workerSlot }, data: {
        reservedUsdMicros: totals._sum.reservedUsdMicros ?? 0n,
        actualUsdMicros: totals._sum.actualUsdMicros ?? 0n,
      } });
      if (!updated.count) throw operatorError('STALE_TASK');
    }, { timeout: 15_000 });
  }

  async claimInferenceFallback(lease: OperatorLease, sourceRequestId: string,
    profile: { profileVersion: string; termsVersion: string; provider?: 'groq' | 'deepseek' | 'openrouter' }) {
    if (!this.lookupProviderRequest) return undefined;
    let projection: AiUsageProjection | undefined;
    try { projection = await this.lookupProviderRequest(sourceRequestId); } catch { return undefined; }
    const failure = projection?.providerFailure;
    if (!projection || !failure || classifyInferenceFallback({ switchConsumed: false, restartSafe: true,
      routeAuthorized: true, budgetReady: true, sourceHasResult: false,
      failure: { provider: failure.provider, origin: failure.errorOrigin === 'NETWORK' && failure.category === 'TRANSPORT_FAILURE'
        ? 'PROVIDER' : failure.errorOrigin, category: failure.category, httpStatus: failure.providerStatus,
        phase: failure.phase, dispatchCertainty: projection.dispatchCertainty } }) !== 'ELIGIBLE') return undefined;
    return this.prisma.$transaction(async tx => {
      await operatorAdmissionLock(tx);
      const generation = await this.activeGeneration(tx);
      const task = await lockOperatorTask(tx, lease.taskId);
      assertOperatorLease(task, lease);
      const checkpoint = task.checkpoint && typeof task.checkpoint === 'object' && !Array.isArray(task.checkpoint)
        ? task.checkpoint as Record<string, unknown> : undefined;
      const payload = task.payload && typeof task.payload === 'object' && !Array.isArray(task.payload)
        ? task.payload as Record<string, unknown> : undefined;
      const grant = payload?.backupConsent as Record<string, unknown> | undefined;
      const controls = task.controls && typeof task.controls === 'object' && !Array.isArray(task.controls)
        ? task.controls as Record<string, unknown> : undefined;
      const elapsed = task.segmentStartedAt ? Date.now() - task.segmentStartedAt.getTime() : 0;
      if (generation !== lease.writerGeneration || task.status !== 'RUNNING' || task.kind !== 'GOAL_TO_SKILLS'
        || task.currentOperationId || !checkpoint || checkpoint.inferenceFallback !== undefined
        || checkpoint.pendingOwnerPrepare !== undefined || checkpoint.pendingAiRequestId !== sourceRequestId
        || controls?.compositionChild !== undefined
        || !grant || grant.accepted !== true || grant.profileVersion !== profile.profileVersion || grant.termsVersion !== profile.termsVersion
        || task.decisionCount >= this.policy.maxCalls || task.toolCount >= this.policy.maxTools
        || task.activeUsedMs + elapsed >= this.policy.maxActiveMs || task.workingExpiresAt <= new Date()
        || await tx.learningOperatorOperation.count({ where: { taskId: task.id } }) !== 0) return undefined;
      const context = checkpoint.context as Record<string, unknown> | undefined;
      if (context?.candidates && Object.keys(context.candidates).length
        || Array.isArray(checkpoint.observations) && checkpoint.observations.some(row => row && typeof row === 'object'
          && 'name' in row && row.name === 'preview_skills')) return undefined;
      const source = await tx.aiProviderRequest.findUnique({ where: { callerService_requestId: { callerService: 'ai-service', requestId: sourceRequestId } } });
      const attempts = await tx.learningOperatorUsageAttempt.findMany({ where: { taskId: task.id } });
      const resourceHash = createHash('sha256').update(task.id).digest('hex');
      if (!source || !['gemini', 'groq', 'deepseek'].includes(source.provider ?? '') || ['SETTLED', 'UNKNOWN'].includes(source.status) || source.profileVersion !== task.profileVersion
        || !source.ownerResourceRef?.startsWith(`OPERATOR_TASK:${resourceHash}:`)
        || !attempts.some(attempt => attempt.requestId === sourceRequestId)
        || attempts.some(attempt => attempt.requestId !== sourceRequestId && ['PENDING', 'UNKNOWN'].includes(attempt.status))) return undefined;
      const backupRootRequestId = deriveFallbackCapabilityRequestId('OPERATOR', task.id, 'DECIDE', task.decisionCount + 1);
      const reasonCode = failure.category === 'RATE_LIMIT_EXCEEDED'
        || failure.category === 'DAILY_QUOTA_EXCEEDED' || failure.providerStatus === 429 ? 'PROVIDER_QUOTA'
        : failure.category === 'TRANSPORT_FAILURE' ? 'PROVIDER_TRANSPORT_UNCERTAIN' : 'PROVIDER_UNAVAILABLE';
      const claim = inferenceFallbackV1Schema.parse({ version: 1, workflowAttempt: 1, switchConsumed: true,
        activeProvider: profile.provider ?? 'groq', sourceRequestId, backupRootRequestId, activeRequestId: backupRootRequestId,
        sourceRevision: task.taskRevision, claimedAt: new Date().toISOString(), reasonCode, state: 'RUNNING',
        sourceRequestIds: attempts.map(attempt => attempt.requestId), backupRequestIds: [backupRootRequestId] });
      const updated = await tx.learningOperatorTask.updateMany({ where: { id: task.id, ownerId: lease.ownerId,
        writerGeneration: generation, leaseToken: lease.leaseToken, workerSlot: lease.workerSlot,
        taskRevision: task.taskRevision, status: 'RUNNING', currentOperationId: null }, data: { decisionCount: { increment: 1 }, checkpoint: operatorJson({
          ...checkpoint, inferenceFallback: claim, pendingAiRequestId: backupRootRequestId,
          workflowSelectionAttempted: false, observations: [], context: {
            actorId: task.ownerId, taskId: task.id, traceId: context?.traceId,
            ownerControlEpoch: context?.ownerControlEpoch, nextProposalRevision: context?.nextProposalRevision,
            observedRefs: [], observedSkills: {}, observedItems: [], readSkills: [], candidates: {},
          },
          inferenceSourceBinding: { requestId: sourceRequestId, inputHash: source.inputHash,
            ownerDispatchAtSwitch: 'NOT_SENT',
            profileVersion: source.profileVersion, backupProfileVersion: profile.profileVersion, backupTermsVersion: profile.termsVersion },
        }) } });
      return updated.count === 1 ? claim : undefined;
    }, { timeout: 15_000 });
  }

  async control(actor: TaskActor, id: string, requestId: string, input: Record<string, unknown>, action: 'input' | 'message' | 'proposal' | 'confirm' | 'cancel', ownerAck?: unknown, invalidationRaw?: unknown) {
    const schema = action === 'input' ? respondOperatorTaskInputSchema : action === 'message' ? sendOperatorMessageInputSchema : action === 'proposal' ? reviseOperatorProposalInputSchema
      : action === 'confirm' ? confirmOperatorTaskInputSchema : cancelOperatorTaskInputSchema;
    if (Object.hasOwn(input, 'requestId') && input.requestId !== requestId) throw operatorError('INVALID_INPUT', 400);
    const parsed = schema.safeParse({ ...input, requestId });
    if (!parsed.success) throw operatorError('INVALID_INPUT', 400);
    const validInput = parsed.data as Record<string, unknown>;
    const grantAck = action === 'confirm' ? ownerGrantAckSchema.safeParse(ownerAck) : undefined;
    if (action === 'confirm' && (!grantAck?.success || grantAck.data.taskId !== id || grantAck.data.requestId !== requestId
      || grantAck.data.operationId !== validInput.operationId || grantAck.data.proposalRevision !== validInput.proposalRevision)) {
      throw operatorError('STALE_PROPOSAL');
    }
    if (this.policy.fixtureTextHashes && ['answer', 'text', 'title'].some(key => typeof validInput[key] === 'string'
      && !this.policy.fixtureTextHashes!.includes(serviceBodyHash(validInput[key])))) throw operatorError('OUTSIDE_SCOPE', 403);
    const hash = operatorRequestHash({ action, input: validInput });
    const storedInput = action === 'input' ? { ...validInput, answer: maskOperatorGoal(String(validInput.answer)) } : validInput;
    let enqueued = false;
    const result = await this.prisma.$transaction(async tx => {
      await operatorAdmissionLock(tx);
      const writerGeneration = await this.activeGeneration(tx);
      const task = await lockOperatorTask(tx, id);
      if (task.writerGeneration !== writerGeneration) throw operatorError('STALE_TASK');
      if (task.ownerId !== actor.userId) throw operatorError('NOT_FOUND', 404);
      const controls = (task.controls ?? {}) as Record<string, { hash: string; requestId?: string }>;
      const receipt = action === 'cancel' ? controls.__cancel : controls[requestId];
      if (receipt) {
        if (action === 'cancel' && receipt.requestId !== requestId) return task;
        if (receipt.hash !== hash) throw operatorError('REQUEST_MISMATCH');
        return task;
      }
      if (controls[requestId]) {
        if (controls[requestId].hash !== hash) throw operatorError('REQUEST_MISMATCH');
        return task;
      }
      if (action === 'cancel') {
        const ownerControls = controls as Record<string, unknown>;
        const currentEpoch = ownerControls.ownerControlEpoch;
        const invalidation = ownerInvalidateRequestSchema.safeParse(invalidationRaw);
        const ack = ownerControlAckSchema.safeParse(ownerAck);
        const committed = task.currentOperationId ? await tx.learningOperatorOperation.findUnique({ where: { id: task.currentOperationId } }) : null;
        const validOwnerControl = invalidation.success && ack.success && invalidation.data.taskId === id && invalidation.data.requestId === requestId
          && invalidation.data.expectedTaskRevision === validInput.expectedTaskRevision && invalidation.data.action === 'CANCEL'
          && invalidation.data.controlEpoch === currentEpoch && ack.data.taskId === id && ack.data.requestId === requestId
          && ack.data.action === 'CANCEL' && ack.data.expectedTaskRevision === validInput.expectedTaskRevision
          && ack.data.controlEpoch === (ack.data.status === 'COMMITTED' ? currentEpoch : Number(currentEpoch) + 1);
        if (!validOwnerControl) {
          throw operatorError('STALE_TASK');
        }
        const revisionMatches = task.taskRevision === validInput.expectedTaskRevision;
        const ownerCommitted = ack.data.status === 'COMMITTED';
        const ownerUncertain = ack.data.status === 'INVALIDATED';
        // A matching Owner epoch fences the task even if its local revision advanced before the ACK arrived.
        const ownerWonControlRace = task.taskRevision > Number(validInput.expectedTaskRevision)
          && ['CANCELLED', 'INVALIDATED'].includes(ack.data.status);
        if (!TERMINAL_STATUSES.includes(task.status) && !revisionMatches && !ownerWonControlRace) throw operatorError('STALE_TASK');
        const storedControls = operatorJson({ ...controls, ownerControlEpoch: ack.data.controlEpoch, __cancel: { hash, requestId } });
        if (ownerCommitted && committed && committed.status !== 'COMMITTED') {
          await tx.learningOperatorOperation.updateMany({ where: { id: committed.id, status: { not: 'COMMITTED' } }, data: { status: 'APPLYING' } });
        } else if (ownerUncertain && committed && !['APPLYING', 'UNKNOWN', 'COMMITTED'].includes(committed.status)) {
          await tx.learningOperatorOperation.updateMany({ where: { id: committed.id, status: { not: 'COMMITTED' } }, data: { status: 'UNKNOWN' } });
        }
        if (ownerUncertain && task.status !== 'COMPLETED') return tx.learningOperatorTask.update({ where: { id }, data: {
          controls: storedControls, status: 'UNKNOWN', outcome: operatorJson({ reason: 'UNKNOWN_OUTCOME' }),
          taskRevision: { increment: 1 }, leaseToken: { increment: 1 }, workerSlot: null, leaseUntil: null, segmentStartedAt: null,
          metadataExpiresAt: this.metadataExpiry(task, new Date()),
        } });
        if (committed?.status === 'COMMITTED' || ownerCommitted || TERMINAL_STATUSES.includes(task.status)) {
          if (!ownerCommitted && !ownerUncertain && committed && committed.status !== 'COMMITTED') await tx.learningOperatorOperation.updateMany({ where: { id: committed.id, status: { in: PENDING_OPERATION_STATUSES } }, data: { status: 'REVOKED' } });
          if ((committed?.status === 'COMMITTED' || ownerCommitted) && task.status !== 'COMPLETED') return tx.learningOperatorTask.update({ where: { id }, data: {
            controls: storedControls, status: 'PARTIAL', outcome: operatorJson({ status: 'APPLIED_UNVERIFIED',
              ...(typeof committed?.planId === 'string' ? { planId: committed.planId } : {}) }),
            taskRevision: { increment: 1 }, leaseToken: { increment: 1 }, workerSlot: null, leaseUntil: null, segmentStartedAt: null,
            metadataExpiresAt: this.metadataExpiry(task, new Date()),
          } });
          return tx.learningOperatorTask.update({ where: { id }, data: { controls: storedControls } });
        }
        if (task.currentOperationId) await tx.learningOperatorOperation.updateMany({ where: { id: task.currentOperationId, status: { not: 'COMMITTED' } }, data: { status: 'REVOKED' } });
        const now = new Date();
        const cancelledTask = await tx.learningOperatorTask.update({ where: { id }, data: { status: 'CANCELLED', controls: storedControls,
          leaseToken: { increment: 1 }, workerSlot: null, leaseUntil: null, segmentStartedAt: null, taskRevision: { increment: 1 },
          metadataExpiresAt: this.metadataExpiry(task, now) } });
        recordAiTaskTerminal('cancelled');
        return cancelledTask;
      }
      if (!this.policy.enabled || task.expiresAt <= new Date()) throw operatorError('EXPIRED');
      if (!isAgentPolicyEnabled(this.policy)) throw operatorError('UNAVAILABLE', 503);
      const browser = browserLiveSession();
      if (browser && (!browser.allows(actor.userId, undefined, 'OPERATOR') || task.acceptedAt.getTime() < browser.startsAt)) {
        throw operatorError('OUTSIDE_SCOPE', 403);
      }
      if (task.taskRevision !== validInput.expectedTaskRevision) throw operatorError('STALE_TASK');
      if (action === 'input' && (task.status !== 'WAITING_INPUT' || task.currentOperationId)) throw operatorError('STALE_TASK');
      if (await tx.learningCompanionTurn.findFirst({ where: { ownerId: actor.userId, status: { in: ['QUEUED', 'RUNNING'] } }, select: { id: true } })) {
        throw operatorError('BUSY', 429);
      }
      const controlCount = Object.keys(controls).filter(key => key !== '__cancel').length;
      if (action !== 'confirm' && controlCount >= 32) throw operatorError('QUOTA_EXCEEDED', 429);
      const now = new Date();
      const oldPayload = (task.payload ?? {}) as Record<string, unknown>;
      let messagePayload = oldPayload;
      let acceptedMessage: OperatorTaskMessage | undefined;
      let ownerControlEpoch: number | undefined;
      if (action === 'confirm') {
        if (!this.policy.allowApply || task.status !== 'WAITING_CONFIRMATION') throw operatorError('STALE_PROPOSAL');
        const controlsValue = task.controls && typeof task.controls === 'object' && !Array.isArray(task.controls)
          ? task.controls as Record<string, unknown> : {};
        if (!grantAck?.success || grantAck.data.controlEpoch !== controlsValue.ownerControlEpoch) throw operatorError('STALE_PROPOSAL');
        const grantExpiresAt = new Date(Math.min(task.expiresAt.getTime(), Date.parse(grantAck.data.expiresAt)));
        if (grantExpiresAt <= now) throw operatorError('STALE_PROPOSAL');
        const op = await tx.learningOperatorOperation.findFirst({ where: { id: String(validInput.operationId), taskId: id, ownerId: actor.userId } });
        if (!op || task.currentOperationId !== op.id || op.status !== 'DRAFT' || op.proposalRevision !== validInput.proposalRevision
          || op.recipeHash !== validInput.recipeHash || op.effectiveHash !== validInput.effectiveHash) throw operatorError('STALE_PROPOSAL');
        await tx.learningOperatorOperation.update({ where: { id: op.id }, data: { status: 'CONFIRMED', grantAt: now,
          grantExpiresAt, grantFence: grantAck.data.controlEpoch, grantPolicy: this.policy.version } });
      } else {
        if (!['WAITING_INPUT', 'WAITING_CONFIRMATION'].includes(task.status)) throw operatorError('STALE_TASK');
        if (action === 'message' || action === 'proposal') {
          const op = task.currentOperationId ? await tx.learningOperatorOperation.findFirst({
            where: { id: task.currentOperationId, taskId: id, ownerId: actor.userId },
          }) : null;
          if (task.currentOperationId && !op) throw operatorError('INTEGRITY_FAILURE', 500);
          if (op && op.status !== 'DRAFT') throw operatorError(op.status === 'UNKNOWN' || op.status === 'APPLYING' ? 'UNKNOWN_OUTCOME' : 'STALE_PROPOSAL');
          if (op) {
            const invalidation = ownerInvalidateRequestSchema.safeParse(invalidationRaw);
            const ack = ownerControlAckSchema.safeParse(ownerAck);
            const currentEpoch = (controls as Record<string, unknown>).ownerControlEpoch;
            const expectedAction = action === 'message' ? 'FEEDBACK' : 'NEW_PROPOSAL';
            if (!invalidation.success || !ack.success || invalidation.data.taskId !== id || invalidation.data.requestId !== requestId
              || invalidation.data.expectedTaskRevision !== task.taskRevision || invalidation.data.operationId !== op.id
              || invalidation.data.proposalRevision !== op.proposalRevision || invalidation.data.action !== expectedAction
              || invalidation.data.controlEpoch !== currentEpoch || ack.data.taskId !== id || ack.data.requestId !== requestId
              || ack.data.expectedTaskRevision !== task.taskRevision || ack.data.action !== expectedAction
              || ack.data.status !== 'INVALIDATED' || ack.data.controlEpoch !== Number(currentEpoch) + 1) {
              throw operatorError('STALE_PROPOSAL');
            }
            ownerControlEpoch = ack.data.controlEpoch;
          } else if (ownerAck !== undefined || invalidationRaw !== undefined) {
            throw operatorError('STALE_PROPOSAL');
          }
        }
        if (action === 'message') {
          const masked = maskOperatorGoal(String(validInput.text));
          acceptedMessage = { id: requestId, role: 'user', text: masked, createdAt: now.toISOString() };
          if (!Array.isArray(oldPayload.messages)) messagePayload = { ...oldPayload,
            messages: legacyOperatorTaskMessages(task.id, task.checkpoint, task.acceptedAt) };
          if (Buffer.byteLength(JSON.stringify([...(Array.isArray(messagePayload.messages) ? messagePayload.messages : []), acceptedMessage]))
            + OPERATOR_ASSISTANT_REPLY_RESERVE_BYTES > OPERATOR_TRANSCRIPT_MAX_BYTES) throw operatorError('QUOTA_EXCEEDED', 429);
        } else if (action === 'input') {
          acceptedMessage = { id: requestId, role: 'user', text: String(storedInput.answer), createdAt: now.toISOString() };
          if (!Array.isArray(oldPayload.messages)) messagePayload = { ...oldPayload,
            messages: legacyOperatorTaskMessages(task.id, task.checkpoint, task.acceptedAt) };
          if (Buffer.byteLength(JSON.stringify([...(Array.isArray(messagePayload.messages) ? messagePayload.messages : []), acceptedMessage]))
            + OPERATOR_ASSISTANT_REPLY_RESERVE_BYTES > OPERATOR_TRANSCRIPT_MAX_BYTES) throw operatorError('QUOTA_EXCEEDED', 429);
        } else {
          const answers = Array.isArray(oldPayload.answers) ? oldPayload.answers : [];
          const hasDraft = isOperatorRecord(storedInput) && 'compositionDraft' in storedInput && storedInput.compositionDraft !== undefined;
          const nextAnswers = hasDraft
            ? [...answers.filter(entry => !(isOperatorRecord(entry) && 'compositionDraft' in entry)), storedInput]
            : [...answers, storedInput];
          if (JSON.stringify(nextAnswers).length > (hasDraft ? 32_000 : 8000)) throw operatorError('INVALID_INPUT', 400);
        }
        if ((action === 'message' || action === 'proposal') && task.currentOperationId) {
          await tx.learningOperatorOperation.update({ where: { id: task.currentOperationId }, data: { status: 'REJECTED' } });
        } else if (task.currentOperationId) {
          await tx.learningOperatorOperation.updateMany({ where: { id: task.currentOperationId, status: 'DRAFT' }, data: { status: 'REJECTED' } });
        }
      }
      let nextPayload: Record<string, unknown> = oldPayload;
      if ((action === 'message' || action === 'input') && acceptedMessage) nextPayload = appendOperatorTaskMessage(messagePayload, acceptedMessage);
      if (action === 'input' || action === 'proposal') {
        const answers = Array.isArray(oldPayload.answers) ? oldPayload.answers : [];
        const hasDraft = action === 'proposal' && isOperatorRecord(storedInput) && 'compositionDraft' in storedInput && storedInput.compositionDraft !== undefined;
        nextPayload = { ...nextPayload, answers: hasDraft
          ? [...answers.filter(entry => !(isOperatorRecord(entry) && 'compositionDraft' in entry)), storedInput]
          : [...answers, storedInput] };
      }
      let nextCheckpoint: Record<string, unknown> | undefined;
      if (action === 'message' && task.status === 'WAITING_CONFIRMATION' && task.currentOperationId) {
        const checkpoint = (task.checkpoint ?? {}) as Record<string, unknown>;
        const op = await tx.learningOperatorOperation.findFirst({ where: { id: task.currentOperationId, taskId: id, ownerId: actor.userId } });
        const draft = op?.payload as { title?: string; excludedCanonicalItemIds?: string[];
          skills?: { label?: string; catalogRef?: { kind?: string; id?: string } }[] } | null;
        const draftSkills = draft?.skills?.filter(skill => skill.catalogRef?.kind === 'ROADMAP') ?? [];
        const context = checkpoint.context as Record<string, unknown> | undefined;
        nextCheckpoint = { ...checkpoint,
          ...(context ? { context: { ...context, candidates: {}, ...(task.kind === 'GOAL_TO_SKILLS'
            ? { observedSkills: {}, observedRefs: [], observedItems: [], readSkills: [],
              observedSkillSnapshots: {}, observedSkillItems: {} } : {}) } } : {}),
          ...(task.kind === 'GOAL_TO_SKILLS'
            ? { observations: [], workflowSelectionAttempted: false, workflowClarificationUsed: false,
              clarificationCount: checkpoint.clarificationCount ?? (checkpoint.workflowClarificationUsed === true ? 1 : 0),
              reviewedGoal: acceptedMessage!.text }
            : Array.isArray(checkpoint.observations) ? { observations: checkpoint.observations.filter(row =>
              typeof row !== 'object' || row === null || !('name' in row) || row.name !== 'preview_skills') } : {}),
          ...(op ? { currentProposal: { title: draft?.title,
            proposalRevision: op.proposalRevision,
            skillRoadmapIds: draftSkills.flatMap(skill => typeof skill.catalogRef?.id === 'string' ? [skill.catalogRef.id] : []),
            skillLabels: draftSkills.flatMap(skill => typeof skill.label === 'string' ? [skill.label] : []),
            ...(draft?.excludedCanonicalItemIds?.length ? { excludedCanonicalItemIds: draft.excludedCanonicalItemIds } : {}),
            ...(isOperatorRecord(checkpoint.currentProposal) && isOperatorRecord(checkpoint.currentProposal.sourceFingerprints)
              ? { sourceFingerprints: checkpoint.currentProposal.sourceFingerprints } : {}),
          } } : {}),
        };
      }
      const confirmPayload = action === 'confirm' ? (() => {
        const payload = appendOperatorTaskMessage(oldPayload, { id: requestId, role: 'user',
          text: 'Xác nhận thao tác đã xem trước.', createdAt: now.toISOString() }, { optional: true });
        if (payload === oldPayload) return payload;
        const priorIds = Array.isArray(oldPayload.syntheticConfirmationMessageIds)
          ? oldPayload.syntheticConfirmationMessageIds.filter((value): value is string => typeof value === 'string').slice(-127) : [];
        return { ...payload, syntheticConfirmationMessageIds: [...new Set([...priorIds, requestId])] };
      })() : undefined;
      if (!await readBackgroundTransportLane(tx)) throw operatorError('UNAVAILABLE', 503);
      const backgroundRevision = task.backgroundRevision + 1;
      const updated = await tx.learningOperatorTask.update({ where: { id }, data: { status: action === 'confirm' ? 'APPLY_QUEUED' : 'QUEUED',
        backgroundRevision: { increment: 1 },
        taskRevision: { increment: 1 }, leaseToken: { increment: 1 }, controls: operatorJson({ ...controls,
          ...(ownerControlEpoch === undefined ? {} : { ownerControlEpoch }), [requestId]: { hash } }),
        ...(confirmPayload ? { payload: operatorJson(confirmPayload) } : {}),
        ...(action !== 'confirm' ? { currentOperationId: null, payload: operatorJson(nextPayload),
          ...(nextCheckpoint ? { checkpoint: operatorJson(nextCheckpoint) } : {}),
          workingExpiresAt: new Date(now.getTime() + this.policy.workingTtlMs) } : {}) } });
      await enqueueBackgroundJob(tx, { kind: 'RUN_OPERATOR', targetId: task.id, targetRevision: backgroundRevision,
        writerGeneration: task.writerGeneration, profileVersion: task.profileVersion, expiresAt: task.expiresAt.toISOString(),
        traceId: safeTraceId(actor.traceId) ?? 'unknown', causationId: requestId });
      enqueued = true;
      return updated;
    });
    if (enqueued) this.emitJobEnqueued();
    return result;
  }

  private async persistOwnerRecoveryEvidence(tx: Prisma.TransactionClient, operation: LearningOperatorOperation,
    rawEvidence: OwnerRecoveryEvidence): Promise<{ outcome: OperatorReadbackOutcome; committed: boolean }> {
    const parsed = ownerRecoveryEvidenceSchema.safeParse(rawEvidence);
    if (!parsed.success) return { outcome: { kind: 'INTEGRITY_FAILURE', reason: 'RECOVERY_EVIDENCE_INVALID' }, committed: false };
    const { receipt, readback } = parsed.data;
    const verifiedKinds = ['COMPLETE', 'APPLIED_THEN_CHANGED', 'APPLIED_THEN_LEARNING_CHANGED'];
    const integrity = (): { outcome: OperatorReadbackOutcome; committed: boolean } =>
      ({ outcome: { kind: 'INTEGRITY_FAILURE', reason: 'RECEIPT_MISMATCH' }, committed: false });
    if (receipt.status !== 'COMMITTED') {
      return { outcome: verifiedKinds.includes(readback.kind) ? { kind: 'INTEGRITY_FAILURE', reason: 'RECEIPT_NOT_COMMITTED' } : readback,
        committed: false };
    }
    const ack = receipt.ack;
    if (!ack || receipt.commandId !== operation.commandId || operation.grantFence !== ack.ownerEpoch
      || operation.receiptKey && operation.receiptKey !== receipt.proofLocator
      || operation.planId && operation.planId !== ack.planId) return integrity();
    if (operation.proof !== null && operation.proof !== undefined) {
      const prior = ownerCommandAckSchema.safeParse(operation.proof);
      if (!prior.success || prior.data.commandId !== ack.commandId || prior.data.planId !== ack.planId
        || prior.data.revision !== ack.revision || prior.data.ownerEpoch !== ack.ownerEpoch
        || prior.data.proofLocator !== ack.proofLocator) return integrity();
    }
    const revisionMismatch = readback.kind === 'COMPLETE' ? readback.currentRevision !== ack.revision
      : readback.kind === 'APPLIED_THEN_CHANGED' ? typeof readback.currentRevision !== 'number' || readback.currentRevision <= ack.revision
        : readback.kind === 'APPLIED_THEN_LEARNING_CHANGED' ? readback.currentRevision !== ack.revision : false;
    if (('planId' in readback && readback.planId !== undefined && readback.planId !== ack.planId)
      || ('committedRevision' in readback && readback.committedRevision !== undefined && readback.committedRevision !== ack.revision)
      || revisionMismatch) {
      await tx.learningOperatorOperation.update({ where: { id: operation.id }, data: {
        status: 'COMMITTED', planId: ack.planId, receiptKey: receipt.proofLocator,
        proof: operatorJson(ack), readback: operatorJson({ kind: 'INTEGRITY_FAILURE', reason: 'READBACK_MISMATCH' }),
      } });
      return { outcome: { kind: 'INTEGRITY_FAILURE', reason: 'READBACK_MISMATCH' }, committed: true };
    }
    await tx.learningOperatorOperation.update({ where: { id: operation.id }, data: {
      status: 'COMMITTED', planId: ack.planId, receiptKey: receipt.proofLocator,
      proof: operatorJson(ack), readback: operatorJson(readback),
    } });
    return { outcome: readback, committed: true };
  }

  async finishOwnerOperation(actor: TaskActor, taskId: string, operationId: string, lease: OperatorLease,
    evidence: OwnerRecoveryEvidence) {
    return this.prisma.$transaction(async tx => {
      const generation = await this.activeGeneration(tx);
      const task = await lockOperatorTask(tx, taskId);
      if (task.writerGeneration !== generation || task.ownerId !== actor.userId || task.currentOperationId !== operationId) throw operatorError('STALE_TASK');
      assertOperatorLease(task, lease);
      const operation = await tx.learningOperatorOperation.findFirst({ where: { id: operationId, taskId, ownerId: actor.userId } });
      if (!operation) throw operatorError('NOT_FOUND', 404);
      const result = await this.persistOwnerRecoveryEvidence(tx, operation, evidence);
      const resolved = result.committed && ['COMPLETE', 'APPLIED_THEN_CHANGED', 'APPLIED_THEN_LEARNING_CHANGED'].includes(result.outcome.kind);
      const job = { kind: 'RECONCILE_OWNER' as const, taskId, operationId, recoveryRevision: task.recoveryRevision };
      if (resolved) await completeOwnerReconcile(tx, job);
      else if (result.outcome.kind === 'INTEGRITY_FAILURE') await failOwnerReconcile(tx, job, 'RECOVERY_INTEGRITY_FAILURE');
      else await retryOwnerReconcile(tx, job, 'OWNER_EVIDENCE_UNRESOLVED');
      const payload = task.payload && typeof task.payload === 'object' && !Array.isArray(task.payload)
        ? appendOperatorTaskMessage(task.payload as Record<string, unknown>, { id: randomUUID(), role: 'assistant',
          text: resolved ? 'Lộ trình đã được lưu và xác minh trong My Roadmap.' : 'Tôi chưa thể xác minh an toàn kết quả lưu. Hãy kiểm tra trạng thái trước khi tiếp tục.',
          createdAt: new Date().toISOString() }, { optional: true }) : task.payload;
      const now = new Date();
      const elapsed = task.segmentStartedAt ? Math.max(0, now.getTime() - task.segmentStartedAt.getTime()) : 0;
      const updated = await tx.learningOperatorTask.updateMany({ where: { id: taskId, ownerId: actor.userId,
        writerGeneration: generation, leaseToken: lease.leaseToken, workerSlot: lease.workerSlot, currentOperationId: operationId },
      data: { status: resolved ? 'COMPLETED' : 'PARTIAL', taskRevision: { increment: 1 },
        outcome: operatorJson(result.outcome), ...(payload ? { payload: operatorJson(payload) } : {}),
        workerSlot: null, leaseUntil: null, segmentStartedAt: null,
        activeUsedMs: Math.min(this.policy.maxActiveMs, task.activeUsedMs + elapsed) } });
      if (!updated.count) throw operatorError('STALE_TASK');
      if (resolved) recordAiTaskTerminal('completed');
      return { task: await tx.learningOperatorTask.findUniqueOrThrow({ where: { id: taskId } }),
        action: resolved ? 'VERIFIED' : 'UNRESOLVED' };
    });
  }

  async recordOwnerNoEffectFence(job: AiAgentJob, raw: OwnerDispatchResolution) {
    const resolution = ownerDispatchResolutionSchema.parse(raw);
    const permit = job.ownerRequest.writerPermit;
    const matchesPermit = resolution.kind === 'NO_EFFECT_FENCED'
      && resolution.expectedWriterPermit.taskId === permit.taskId
      && resolution.expectedWriterPermit.writerGeneration === permit.writerGeneration
      && resolution.expectedWriterPermit.leaseToken === permit.leaseToken
      && resolution.expectedWriterPermit.permitId === permit.permitId
      && resolution.expectedWriterPermit.expiresAt === permit.expiresAt;
    if (!matchesPermit || resolution.taskId !== job.taskId || resolution.commandId !== job.ownerRequest.commandId) {
      throw operatorError('INTEGRITY_FAILURE', 500);
    }

    return this.prisma.$transaction(async tx => {
      const task = await lockOperatorTask(tx, job.taskId);
      if (task.recoveryRevision !== job.recoveryRevision || task.currentOperationId !== job.operationId) {
        await completeOwnerReconcile(tx, job);
        return 'STALE';
      }
      const operation = await tx.learningOperatorOperation.findFirst({ where: {
        id: job.operationId, taskId: job.taskId, ownerId: task.ownerId,
      } });
      const taskControls = task.controls && typeof task.controls === 'object' && !Array.isArray(task.controls)
        ? task.controls as Record<string, unknown> : {};
      if (!operation || operation.commandId !== job.ownerRequest.commandId
        || operation.proposalRevision !== job.ownerRequest.proposalRevision
        || operation.recipeHash !== job.ownerRequest.recipeHash || operation.effectiveHash !== job.ownerRequest.effectiveHash
        || taskControls.ownerControlEpoch !== job.ownerRequest.controlEpoch) {
        await failOwnerReconcile(tx, job, 'RECOVERY_TARGET_MISMATCH');
        return 'QUARANTINED';
      }
      if (operation.status === 'CONFIRMED' && task.status === 'PARTIAL') {
        const previous = ownerDispatchResolutionSchema.safeParse(task.outcome);
        const sameFence = previous.success && previous.data.kind === 'NO_EFFECT_FENCED'
          && previous.data.commandId === resolution.commandId
          && previous.data.expectedWriterPermit.permitId === resolution.expectedWriterPermit.permitId
          && previous.data.expectedWriterPermit.writerGeneration === resolution.expectedWriterPermit.writerGeneration
          && previous.data.expectedWriterPermit.leaseToken === resolution.expectedWriterPermit.leaseToken
          && previous.data.fencedThrough.writerGeneration === resolution.fencedThrough.writerGeneration
          && previous.data.fencedThrough.leaseToken === resolution.fencedThrough.leaseToken;
        if (!sameFence) {
          await failOwnerReconcile(tx, job, 'RECOVERY_STATE_MISMATCH');
          return 'QUARANTINED';
        }
        await completeOwnerReconcile(tx, job);
        return 'FENCED';
      }
      // Append and archive operations store their target plan before any Owner write.
      if (!['APPLYING', 'UNKNOWN'].includes(operation.status) || operation.proof || operation.receiptKey) {
        await failOwnerReconcile(tx, job, 'RECOVERY_STATE_MISMATCH');
        return 'QUARANTINED';
      }

      const changed = await tx.learningOperatorOperation.updateMany({ where: {
        id: operation.id, taskId: job.taskId, ownerId: task.ownerId, commandId: job.ownerRequest.commandId,
        status: { in: ['APPLYING', 'UNKNOWN'] },
      }, data: { status: 'CONFIRMED' } });
      if (changed.count !== 1) throw operatorError('STALE_TASK');
      const now = new Date();
      const elapsed = task.segmentStartedAt ? Math.max(0, now.getTime() - task.segmentStartedAt.getTime()) : 0;
      const updated = await tx.learningOperatorTask.updateMany({ where: {
        id: task.id, recoveryRevision: job.recoveryRevision, currentOperationId: job.operationId,
      }, data: { status: 'PARTIAL', taskRevision: { increment: 1 }, leaseToken: { increment: 1 },
        outcome: operatorJson(resolution), workerSlot: null, leaseUntil: null, heartbeatAt: null, segmentStartedAt: null,
        activeUsedMs: Math.min(this.policy.maxActiveMs, task.activeUsedMs + elapsed) } });
      if (!updated.count) throw operatorError('STALE_TASK');
      await completeOwnerReconcile(tx, job);
      return 'FENCED';
    });
  }

  async reconcileOwnerOperationJob(job: AiAgentJob, evidence: OwnerRecoveryEvidence) {
    return this.prisma.$transaction(async tx => {
      const task = await lockOperatorTask(tx, job.taskId);
      if (task.recoveryRevision !== job.recoveryRevision || task.currentOperationId !== job.operationId) {
        await completeOwnerReconcile(tx, job);
        return 'STALE';
      }
      const operation = await tx.learningOperatorOperation.findFirst({ where: {
        id: job.operationId, taskId: job.taskId, ownerId: task.ownerId,
      } });
      if (!operation) {
        await failOwnerReconcile(tx, job, 'RECOVERY_TARGET_MISSING');
        return 'MISSING';
      }

      const reconciled = await this.persistOwnerRecoveryEvidence(tx, operation, evidence);
      const resolved = reconciled.committed
        && ['COMPLETE', 'APPLIED_THEN_CHANGED', 'APPLIED_THEN_LEARNING_CHANGED'].includes(reconciled.outcome.kind);
      const terminalIntegrityFailure = reconciled.outcome.kind === 'INTEGRITY_FAILURE';
      if (resolved || task.status !== 'PARTIAL') {
        const updated = await tx.learningOperatorTask.updateMany({ where: {
          id: task.id, recoveryRevision: job.recoveryRevision, currentOperationId: job.operationId,
        }, data: {
          status: resolved ? 'COMPLETED' : 'PARTIAL', taskRevision: { increment: 1 },
          outcome: operatorJson(reconciled.outcome),
          ...(task.leaseUntil || task.workerSlot !== null ? { leaseToken: { increment: 1 }, workerSlot: null, leaseUntil: null,
            heartbeatAt: null, segmentStartedAt: null } : {}),
        } });
        if (updated.count !== 1) throw operatorError('STALE_TASK');
      } else {
        await tx.learningOperatorTask.update({ where: { id: task.id }, data: { outcome: operatorJson(reconciled.outcome) } });
      }

      if (resolved) {
        recordAiTaskTerminal('completed');
        await completeOwnerReconcile(tx, job);
        return 'VERIFIED';
      }
      if (terminalIntegrityFailure) {
        await failOwnerReconcile(tx, job, 'RECOVERY_INTEGRITY_FAILURE');
        return 'QUARANTINED';
      }
      await retryOwnerReconcile(tx, job, 'OWNER_EVIDENCE_UNRESOLVED');
      return 'UNRESOLVED';
    });
  }

  async recover(actor: TaskActor, id: string, input: Record<string, unknown>, reconcileOwnerEffect: (operationId: string) => Promise<OwnerRecoveryEvidence>,
    lookupPreparedReceipt?: (commandId: string) => Promise<import('@lms/types').OwnerReceiptResult>) {
    const parsed = recoverOperatorTaskInputSchema.safeParse(input);
    if (!parsed.success) throw operatorError('INVALID_INPUT', 400);
    this.assertLearner(actor);
    const { requestId, expectedTaskRevision } = parsed.data;
    const hash = operatorRequestHash({ action: 'recover', input: parsed.data });
    const initial = await this.get(actor, id);
    const initialControls = (initial.controls ?? {}) as Record<string, { hash: string; action?: string }>;
    const prior = initialControls[requestId];
    if (prior) {
      if (prior.hash !== hash) throw operatorError('REQUEST_MISMATCH');
      return { task: initial, action: prior.action ?? 'VERIFIED' };
    }
    if (initial.taskRevision !== expectedTaskRevision) throw operatorError('STALE_TASK');

    const initialCheckpoint = initial.checkpoint && typeof initial.checkpoint === 'object' && !Array.isArray(initial.checkpoint)
      ? initial.checkpoint as Record<string, unknown> : undefined;
    const pendingAiRequestId = typeof initialCheckpoint?.pendingAiRequestId === 'string' ? initialCheckpoint.pendingAiRequestId : undefined;
    const initialOutcome = initial.outcome as { reason?: unknown; kind?: unknown } | null;
    const projectedUnknown = initial.status === 'PARTIAL'
      && (initialOutcome?.reason === 'UNKNOWN_OUTCOME' || initialOutcome?.kind === 'UNKNOWN');
    const expiredPrepare = initialCheckpoint?.expiredOwnerPrepare;
    if ((initial.status === 'UNKNOWN' || projectedUnknown) && !initial.currentOperationId && expiredPrepare !== undefined) {
      const locator = z.object({ commandId: z.string().uuid(), operationId: z.string().uuid(), proposalRevision: z.number().int().positive(),
        controlEpoch: z.number().int().positive(), requestHash: z.string().regex(/^[a-f0-9]{64}$/u) }).strict().safeParse(expiredPrepare);
      if (!locator.success || locator.data.commandId !== stableOwnerCommandId(id, locator.data.proposalRevision)
        || locator.data.operationId !== stableOwnerOperationId(id, locator.data.proposalRevision)) throw operatorError('UNKNOWN_OUTCOME');
      if (!lookupPreparedReceipt) throw operatorError('UNAVAILABLE', 503);
      let outcome: Awaited<ReturnType<typeof lookupPreparedReceipt>>;
      try { outcome = await lookupPreparedReceipt(locator.data.commandId); }
      catch { throw operatorError('UNAVAILABLE', 503); }
      if (outcome.commandId !== locator.data.commandId) throw operatorError('UNKNOWN_OUTCOME');
      return this.prisma.$transaction(async tx => {
        await operatorAdmissionLock(tx);
        const generation = await this.activeGeneration(tx);
        const task = await lockOperatorTask(tx, id);
        if (task.writerGeneration !== generation) throw operatorError('STALE_TASK');
        if (task.ownerId !== actor.userId) throw operatorError('NOT_FOUND', 404);
        const controls = (task.controls ?? {}) as Record<string, { hash: string; action?: string }>;
        const receipt = controls[requestId];
        if (receipt) {
          if (receipt.hash !== hash) throw operatorError('REQUEST_MISMATCH');
          return { task, action: receipt.action ?? 'UNRESOLVED' };
        }
        if (task.taskRevision !== expectedTaskRevision || task.status !== initial.status || task.currentOperationId
          || serviceBodyHash(task.checkpoint) !== serviceBodyHash(initialCheckpoint)) throw operatorError('UNKNOWN_OUTCOME');
        const expired = (outcome.status === 'REVOKED' || outcome.status === 'NOT_FOUND' && task.expiresAt <= new Date())
          && !pendingAiRequestId;
        const action = expired ? 'VERIFIED' : 'UNRESOLVED';
        const updated = await tx.learningOperatorTask.update({ where: { id }, data: { taskRevision: { increment: 1 },
          ...(expired ? { status: 'EXPIRED', checkpoint: Prisma.DbNull, outcome: operatorJson({ reason: 'EXPIRED' }) } : {}),
          controls: operatorJson({ ...controls, [requestId]: { hash, action } }) } });
        return { task: updated, action };
      });
    }
    if ((initial.status === 'UNKNOWN' || projectedUnknown) && !initial.currentOperationId
      && initialCheckpoint?.pendingOwnerPrepare === undefined && initialCheckpoint?.expiredOwnerPrepare === undefined && pendingAiRequestId) {
      if (!z.string().uuid().safeParse(pendingAiRequestId).success || !this.lookupProviderRequest) throw operatorError('UNAVAILABLE', 503);
      const attempt = await this.prisma.learningOperatorUsageAttempt.findUnique({ where: { requestId: pendingAiRequestId } });
      if (!attempt || attempt.taskId !== id || attempt.profileVersion !== initial.profileVersion) throw operatorError('UNKNOWN_OUTCOME');
      try { await this.lookupProviderRequest(pendingAiRequestId); }
      catch { throw operatorError('UNAVAILABLE', 503); }
      return this.prisma.$transaction(async tx => {
        await operatorAdmissionLock(tx);
        const generation = await this.activeGeneration(tx);
        const task = await lockOperatorTask(tx, id);
        if (task.writerGeneration !== generation) throw operatorError('STALE_TASK');
        if (task.ownerId !== actor.userId) throw operatorError('NOT_FOUND', 404);
        const controls = (task.controls ?? {}) as Record<string, { hash: string; action?: string }>;
        const receipt = controls[requestId];
        if (receipt) {
          if (receipt.hash !== hash) throw operatorError('REQUEST_MISMATCH');
          return { task, action: receipt.action ?? 'UNRESOLVED' };
        }
        const checkpoint = task.checkpoint && typeof task.checkpoint === 'object' && !Array.isArray(task.checkpoint)
          ? task.checkpoint as Record<string, unknown> : undefined;
        const currentAttempt = await tx.learningOperatorUsageAttempt.findUnique({ where: { requestId: pendingAiRequestId } });
        if (task.taskRevision !== expectedTaskRevision || task.status !== initial.status || task.currentOperationId
          || checkpoint?.pendingOwnerPrepare !== undefined || checkpoint?.expiredOwnerPrepare !== undefined
          || checkpoint?.pendingAiRequestId !== pendingAiRequestId || !currentAttempt || currentAttempt.taskId !== id
          || currentAttempt.profileVersion !== task.profileVersion) throw operatorError('UNKNOWN_OUTCOME');
        const updated = await tx.learningOperatorTask.update({ where: { id }, data: { status: 'UNKNOWN',
          taskRevision: { increment: 1 }, controls: operatorJson({ ...controls, [requestId]: { hash, action: 'UNRESOLVED' } }) } });
        return { task: updated, action: 'UNRESOLVED' };
      });
    }
    const pending = initialCheckpoint?.pendingOwnerPrepare && typeof initialCheckpoint.pendingOwnerPrepare === 'object'
      && !Array.isArray(initialCheckpoint.pendingOwnerPrepare) ? initialCheckpoint.pendingOwnerPrepare as Record<string, unknown> : undefined;
    if (initialCheckpoint && pending && ['PARTIAL', 'UNKNOWN'].includes(initial.status) && !initial.currentOperationId
      && (initial.outcome as { reason?: unknown } | null)?.reason === 'UNKNOWN_OUTCOME') {
      const request = ownerPrepareRequestSchema.safeParse(pending.request);
      const args = operatorDecisionSchema.safeParse({ kind: 'tool', name: 'preview_skills', args: pending.args });
      const context = initialCheckpoint.context && typeof initialCheckpoint.context === 'object' && !Array.isArray(initialCheckpoint.context)
        ? initialCheckpoint.context as Record<string, unknown> : undefined;
      const controls = initial.controls && typeof initial.controls === 'object' && !Array.isArray(initial.controls)
        ? initial.controls as Record<string, unknown> : {};
      const directInput = startOperatorTaskInputSchema.safeParse(initial.payload);
      const directRecipe = directInput.success && directInput.data.kind === 'EDIT_OWNED_ROADMAP'
        && 'recipe' in directInput.data ? ownerItemActionInputV2Schema.safeParse(directInput.data.recipe) : undefined;
      const requestSkills = request.success && request.data.recipe.mode === 'SKILLS'
        ? request.data.recipe.skills.map(skill => skill.catalogRef?.kind === 'ROADMAP' ? skill.catalogRef.id : undefined) : [];
      const exactPendingPrepare = request.success && args.success && args.data.kind === 'tool' && args.data.name === 'preview_skills'
        && request.data.recipe.mode === 'SKILLS' && request.data.taskId === id && request.data.operationId === stableOwnerOperationId(id, request.data.proposalRevision)
        && request.data.recipe.commandId === stableOwnerCommandId(id, request.data.proposalRevision)
        && request.data.proposalRevision === context?.nextProposalRevision
        && request.data.expectedControlEpoch === context?.ownerControlEpoch && request.data.expectedControlEpoch === controls.ownerControlEpoch
        && requestSkills.length > 0 && requestSkills.every((skillId): skillId is string => typeof skillId === 'string')
        && args.data.args.roadmapIds.length === requestSkills.length
        && args.data.args.roadmapIds.every((skillId, index) => skillId === requestSkills[index])
        && serviceBodyHash([...new Set(args.data.args.excludedCanonicalItemIds ?? [])].sort())
          === serviceBodyHash(request.data.recipe.excludedCanonicalItemIds ?? [])
        && (args.data.args.title === undefined || args.data.args.title === request.data.recipe.title)
        && pending.requestHash === serviceBodyHash(request.data) && !initialCheckpoint.pendingAiRequestId;
      const exactV2PendingPrepare = request.success && directInput.success && directInput.data.kind === 'EDIT_OWNED_ROADMAP'
        && 'recipe' in directInput.data && directRecipe?.success && request.data.recipe.mode.startsWith('ITEM_')
        && initial.kind === 'EDIT_OWNED_ROADMAP' && directInput.data.operations.length === 1
        && directInput.data.operations[0] === directInput.data.recipe.mode
        && serviceBodyHash(controls.ownerEditOperations ?? null) === serviceBodyHash(directInput.data.operations)
        && directInput.data.operations.includes(directRecipe.data.mode)
        && pending.args !== null && typeof pending.args === 'object' && !Array.isArray(pending.args)
        && serviceBodyHash(pending.args) === serviceBodyHash({ kind: 'V2_RECIPE', recipe: directRecipe.data })
        && serviceBodyHash({ commandId: request.data.recipe.commandId, ...directRecipe.data }) === serviceBodyHash(request.data.recipe)
        && request.data.recipe.mode === directRecipe.data.mode && request.data.recipe.planId === directRecipe.data.planId
        && request.data.recipe.expectedRevision === directRecipe.data.expectedRevision
        && request.data.taskId === id && request.data.operationId === stableOwnerOperationId(id, request.data.proposalRevision)
        && request.data.recipe.commandId === stableOwnerCommandId(id, request.data.proposalRevision)
        && request.data.proposalRevision === context?.nextProposalRevision
        && request.data.expectedControlEpoch === context?.ownerControlEpoch && request.data.expectedControlEpoch === controls.ownerControlEpoch
        && context?.editTarget !== undefined && serviceBodyHash(context.editTarget) === serviceBodyHash({
          planId: directRecipe.data.planId, expectedRevision: directRecipe.data.expectedRevision,
        }) && pending.requestHash === serviceBodyHash(request.data) && !initialCheckpoint.pendingAiRequestId;
      const exactNativeDelta = request.success && request.data.taskId === id
        && request.data.operationId === stableOwnerOperationId(id, request.data.proposalRevision)
        && request.data.recipe.commandId === stableOwnerCommandId(id, request.data.proposalRevision)
        && request.data.expectedControlEpoch === controls.ownerControlEpoch
        && pending.requestHash === serviceBodyHash(request.data) && !initialCheckpoint.pendingAiRequestId
        && ((request.data.recipe.mode === 'ADD_SKILL' && initial.kind === 'GOAL_TO_SKILLS'
          && serviceBodyHash({ planId: request.data.recipe.planId, expectedRevision: request.data.recipe.expectedRevision,
            skillRoadmapId: request.data.recipe.skillRoadmapId }) === serviceBodyHash(
            isOperatorRecord(initial.payload) ? initial.payload.append : undefined))
          || (request.data.recipe.mode === 'ARCHIVE' && initial.kind === 'ARCHIVE_CREATED_PLAN'
            && request.data.proposalRevision === 1));
      if (!exactPendingPrepare && !exactV2PendingPrepare && !exactNativeDelta) throw operatorError('UNKNOWN_OUTCOME');

      let enqueued = false;
      const result = await this.prisma.$transaction(async tx => {
        await operatorAdmissionLock(tx);
        const generation = await this.activeGeneration(tx);
        const task = await lockOperatorTask(tx, id);
        if (task.writerGeneration !== generation) throw operatorError('STALE_TASK');
        if (task.ownerId !== actor.userId) throw operatorError('NOT_FOUND', 404);
        const controls = (task.controls ?? {}) as Record<string, { hash: string; action?: string }>;
        const receipt = controls[requestId];
        if (receipt) {
          if (receipt.hash !== hash) throw operatorError('REQUEST_MISMATCH');
          return { task, action: receipt.action ?? 'RESUMED' };
        }
        const currentCheckpoint = task.checkpoint && typeof task.checkpoint === 'object' && !Array.isArray(task.checkpoint)
          ? task.checkpoint as Record<string, unknown> : undefined;
        const currentPending = currentCheckpoint?.pendingOwnerPrepare && typeof currentCheckpoint.pendingOwnerPrepare === 'object'
          && !Array.isArray(currentCheckpoint.pendingOwnerPrepare) ? currentCheckpoint.pendingOwnerPrepare as Record<string, unknown> : undefined;
        const now = new Date();
        const uncertainAttempt = await tx.learningOperatorUsageAttempt.findFirst({
          where: { taskId: id, status: { in: ['PENDING', 'UNKNOWN'] }, requestId: { notIn: retainedInferenceSources(task) } }, select: { id: true },
        });
        const otherUnknownWrite = await tx.learningOperatorOperation.findFirst({ where: { ownerId: actor.userId, status: { in: ['UNKNOWN', 'APPLYING'] } }, select: { id: true } });
        if (task.taskRevision !== expectedTaskRevision || task.status !== initial.status || task.currentOperationId
          || task.kind !== initial.kind || !currentPending || serviceBodyHash(currentPending) !== serviceBodyHash(pending)
          || (exactNativeDelta || exactV2PendingPrepare) && serviceBodyHash(task.payload) !== serviceBodyHash(initial.payload)
          || !this.policy.enabled || !isAgentPolicyEnabled(this.policy) || task.policyVersion !== this.policy.version
          || task.manifestVersion !== this.policy.manifestVersion || task.profileVersion !== this.policy.profileVersion
          || this.policy.providerEnabled && task.kind !== 'ARCHIVE_CREATED_PLAN' && task.consentVersion !== this.policy.provider?.termsVersion
          || task.expiresAt <= now || task.workingExpiresAt <= now || uncertainAttempt || otherUnknownWrite) throw operatorError('UNKNOWN_OUTCOME');
        if (!await readBackgroundTransportLane(tx)) throw operatorError('UNAVAILABLE', 503);
        const backgroundRevision = task.backgroundRevision + 1;
        const updated = await tx.learningOperatorTask.update({ where: { id }, data: { status: 'QUEUED', outcome: Prisma.DbNull,
          backgroundRevision: { increment: 1 }, taskRevision: { increment: 1 },
          controls: operatorJson({ ...controls, [requestId]: { hash, action: 'RESUMED' } }) } });
        await enqueueBackgroundJob(tx, { kind: 'RUN_OPERATOR', targetId: task.id, targetRevision: backgroundRevision,
          writerGeneration: task.writerGeneration, profileVersion: task.profileVersion, expiresAt: task.expiresAt.toISOString(),
          traceId: safeTraceId(actor.traceId) ?? 'unknown', causationId: requestId });
        enqueued = true;
        return { task: updated, action: 'RESUMED' };
      });
      if (enqueued) this.emitJobEnqueued();
      return result;
    }

    const fencedResolution = ownerDispatchResolutionSchema.safeParse(initial.outcome);
    if (initial.status === 'PARTIAL' && initial.currentOperationId && fencedResolution.success
      && fencedResolution.data.kind === 'NO_EFFECT_FENCED' && fencedResolution.data.taskId === id) {
      const operation = await this.prisma.learningOperatorOperation.findFirst({ where: {
        id: initial.currentOperationId, taskId: id, ownerId: actor.userId, status: 'CONFIRMED',
      } });
      if (operation?.commandId === fencedResolution.data.commandId) {
        let enqueued = false;
        const result = await this.prisma.$transaction(async tx => {
          await operatorAdmissionLock(tx);
          const generation = await this.activeGeneration(tx);
          const task = await lockOperatorTask(tx, id);
          if (task.writerGeneration !== generation) throw operatorError('STALE_TASK');
          if (task.ownerId !== actor.userId) throw operatorError('NOT_FOUND', 404);
          const controls = (task.controls ?? {}) as Record<string, { hash: string; action?: string }>;
          const receipt = controls[requestId];
          if (receipt) {
            if (receipt.hash !== hash) throw operatorError('REQUEST_MISMATCH');
            return { task, action: receipt.action ?? 'RESUMED' };
          }
          const currentResolution = ownerDispatchResolutionSchema.safeParse(task.outcome);
          const now = new Date();
          const currentOperation = await tx.learningOperatorOperation.findFirst({ where: {
            id: task.currentOperationId!, taskId: id, ownerId: actor.userId, status: 'CONFIRMED',
          } });
          if (task.taskRevision !== expectedTaskRevision || task.status !== 'PARTIAL'
            || task.currentOperationId !== operation.id || !currentResolution.success
            || currentResolution.data.kind !== 'NO_EFFECT_FENCED'
            || currentResolution.data.commandId !== operation.commandId
            || JSON.stringify(currentResolution.data) !== JSON.stringify(fencedResolution.data)
            || !currentOperation || currentOperation.commandId !== operation.commandId
            || !this.policy.enabled || !this.policy.allowApply || !isAgentPolicyEnabled(this.policy)
            || task.policyVersion !== this.policy.version || task.manifestVersion !== this.policy.manifestVersion
            || task.profileVersion !== this.policy.profileVersion || task.expiresAt <= now || task.workingExpiresAt <= now
            || this.policy.providerEnabled && task.consentVersion !== this.policy.provider?.termsVersion
            || !currentOperation.grantExpiresAt || currentOperation.grantExpiresAt <= now
            || currentOperation.grantPolicy !== this.policy.version) throw operatorError('UNKNOWN_OUTCOME');
          if (!await readBackgroundTransportLane(tx)) throw operatorError('UNAVAILABLE', 503);
          const backgroundRevision = task.backgroundRevision + 1;
          const updated = await tx.learningOperatorTask.update({ where: { id }, data: { status: 'APPLY_QUEUED',
            outcome: Prisma.DbNull, backgroundRevision: { increment: 1 }, taskRevision: { increment: 1 },
            controls: operatorJson({ ...controls, [requestId]: { hash, action: 'RESUMED' } }) } });
          await enqueueBackgroundJob(tx, { kind: 'RUN_OPERATOR', targetId: task.id, targetRevision: backgroundRevision,
            writerGeneration: task.writerGeneration, profileVersion: task.profileVersion, expiresAt: task.expiresAt.toISOString(),
            traceId: safeTraceId(actor.traceId) ?? 'unknown', causationId: requestId });
          enqueued = true;
          return { task: updated, action: 'RESUMED' };
        });
        if (enqueued) this.emitJobEnqueued();
        return result;
      }
    }

    const unresolved = initial.currentOperationId ? await this.prisma.learningOperatorOperation.findFirst({
      where: { id: initial.currentOperationId, taskId: id, ownerId: actor.userId,
        status: { in: ['UNKNOWN', 'APPLYING', 'COMMITTED', ...(['UNKNOWN', 'PARTIAL'].includes(initial.status) ? ['CONFIRMED'] : [])] } },
    }) : null;
    const legacyRevoked = !unresolved && ['PARTIAL', 'UNKNOWN'].includes(initial.status)
      && (initialOutcome?.reason === 'UNKNOWN_OUTCOME' || initialOutcome?.kind === 'UNKNOWN') && initial.currentOperationId
      ? await this.prisma.learningOperatorOperation.findFirst({
        where: { id: initial.currentOperationId, taskId: id, ownerId: actor.userId, status: 'REVOKED' },
      }) : null;
    const recoverableOperation = unresolved ?? legacyRevoked;
    if (recoverableOperation) {
      let evidence: OwnerRecoveryEvidence;
      try { evidence = await reconcileOwnerEffect(recoverableOperation.id); }
      catch { evidence = { receipt: { status: 'UNKNOWN', commandId: recoverableOperation.commandId },
        readback: { kind: 'UNKNOWN', reason: 'READBACK_UNAVAILABLE' } }; }
      return this.prisma.$transaction(async tx => {
        await operatorAdmissionLock(tx);
        const generation = await this.activeGeneration(tx);
        const task = await lockOperatorTask(tx, id);
        if (task.writerGeneration !== generation) throw operatorError('STALE_TASK');
        if (task.ownerId !== actor.userId) throw operatorError('NOT_FOUND', 404);
        const controls = (task.controls ?? {}) as Record<string, { hash: string; action?: string }>;
        const receipt = controls[requestId];
        if (receipt) {
          if (receipt.hash !== hash) throw operatorError('REQUEST_MISMATCH');
          return { task, action: receipt.action ?? 'VERIFIED' };
        }
        const recoverableStatus = initial.status === 'UNKNOWN' ? 'UNKNOWN' : 'PARTIAL';
        if (task.taskRevision !== expectedTaskRevision || task.status !== recoverableStatus || task.currentOperationId !== recoverableOperation.id) throw operatorError('STALE_TASK');
        const reconciled = await this.persistOwnerRecoveryEvidence(tx, recoverableOperation, evidence);
        const outcome = reconciled.outcome;
        const resolved = reconciled.committed
          && ['COMPLETE', 'APPLIED_THEN_CHANGED', 'APPLIED_THEN_LEARNING_CHANGED'].includes(outcome.kind);
        const recoveryJob = { kind: 'RECONCILE_OWNER' as const, taskId: id, operationId: recoverableOperation.id,
          recoveryRevision: task.recoveryRevision };
        if (resolved) await completeOwnerReconcile(tx, recoveryJob);
        else if (outcome.kind === 'INTEGRITY_FAILURE') await failOwnerReconcile(tx, recoveryJob, 'RECOVERY_INTEGRITY_FAILURE');
        else await retryOwnerReconcile(tx, recoveryJob, 'OWNER_EVIDENCE_UNRESOLVED', true);
        const action = resolved ? 'VERIFIED' : 'UNRESOLVED';
        const assistantText = resolved ? 'Đã xác minh lại trạng thái lộ trình trong My Roadmap.' : 'Kết quả thao tác vẫn chưa thể xác minh. Tôi chưa gửi lại hoặc tạo lộ trình thay thế.';
        const nextPayload = task.payload && typeof task.payload === 'object' && !Array.isArray(task.payload)
          ? appendOperatorTaskMessage(task.payload as Record<string, unknown>,
            { id: randomUUID(), role: 'assistant', text: assistantText, createdAt: new Date().toISOString() }, { optional: true }) : task.payload;
        const updated = await tx.learningOperatorTask.update({ where: { id }, data: { status: resolved ? 'COMPLETED' : recoverableStatus,
          outcome: operatorJson(outcome), taskRevision: { increment: 1 }, controls: operatorJson({ ...controls, [requestId]: { hash, action } }),
          ...(nextPayload ? { payload: operatorJson(nextPayload) } : {}) } });
        if (resolved) recordAiTaskTerminal('completed');
        return { task: updated, action };
      });
    }

    if (initial.status === 'UNKNOWN') throw operatorError('UNKNOWN_OUTCOME');

    const initialReadOutage = initialOutcome?.reason === 'SOURCE_UNAVAILABLE' && hasUnavailableReadObservation(initialCheckpoint);
    if (initial.status === 'PARTIAL' && !initial.currentOperationId
      && (['UNAVAILABLE', 'CAPACITY_UNAVAILABLE'].includes(String(initialOutcome?.reason)) || initialReadOutage)) {
      await this.assertCapacityAvailable();
    }

    let enqueued = false;
    const result = await this.prisma.$transaction(async tx => {
      await operatorAdmissionLock(tx);
      const generation = await this.activeGeneration(tx);
      const task = await lockOperatorTask(tx, id);
      if (task.writerGeneration !== generation) throw operatorError('STALE_TASK');
      if (task.ownerId !== actor.userId) throw operatorError('NOT_FOUND', 404);
      const controls = (task.controls ?? {}) as Record<string, { hash: string; action?: string }>;
      const receipt = controls[requestId];
      if (receipt) {
        if (receipt.hash !== hash) throw operatorError('REQUEST_MISMATCH');
        return { task, action: receipt.action ?? 'RESUMED' };
      }
      if (task.taskRevision !== expectedTaskRevision || task.status !== 'PARTIAL' || task.currentOperationId) throw operatorError('STALE_TASK');
      const outcome = task.outcome as { reason?: unknown } | null;
      const now = new Date();
      const checkpoint = task.checkpoint && typeof task.checkpoint === 'object' && !Array.isArray(task.checkpoint)
        ? task.checkpoint as Record<string, unknown> : null;
      const pendingRequestId = typeof checkpoint?.pendingAiRequestId === 'string' ? checkpoint.pendingAiRequestId : undefined;
      const sourceReadRetry = outcome?.reason === 'SOURCE_UNAVAILABLE' && hasUnavailableReadObservation(checkpoint);
      if (!(['UNAVAILABLE', 'CAPACITY_UNAVAILABLE'].includes(String(outcome?.reason)) || sourceReadRetry)
        || task.kind !== 'GOAL_TO_SKILLS' || !this.policy.enabled
        || !isAgentPolicyEnabled(this.policy) || task.policyVersion !== this.policy.version
        || task.manifestVersion !== this.policy.manifestVersion || task.profileVersion !== this.policy.profileVersion
        || this.policy.providerEnabled && task.consentVersion !== this.policy.provider?.termsVersion
        || task.expiresAt <= now || task.workingExpiresAt <= now || !task.payload
        || task.decisionCount >= this.policy.maxCalls || task.toolCount >= this.policy.maxTools || task.activeUsedMs >= this.policy.maxActiveMs) throw operatorError('UNKNOWN_OUTCOME');
      if (pendingRequestId) {
        const attempt = await tx.learningOperatorUsageAttempt.findUnique({ where: { requestId: pendingRequestId } });
        if (!attempt || attempt.taskId !== task.id || attempt.profileVersion !== task.profileVersion
          || attempt.status !== 'FAILED' || attempt.outcome !== 'CENTRAL_REQUEST_FAILED'
          || attempt.reservedUsdMicros !== 0n || attempt.actualUsdMicros !== null && attempt.actualUsdMicros !== 0n) {
          throw operatorError('UNKNOWN_OUTCOME');
        }
      } else if (outcome?.reason === 'CAPACITY_UNAVAILABLE') throw operatorError('UNKNOWN_OUTCOME');
      if (await tx.learningCompanionTurn.findFirst({ where: { ownerId: actor.userId, status: { in: ['QUEUED', 'RUNNING'] } }, select: { id: true } })) {
        throw operatorError('BUSY', 429);
      }
      const uncertainAttempt = await tx.learningOperatorUsageAttempt.findFirst({
        where: { taskId: id, status: { in: ['PENDING', 'UNKNOWN'] }, requestId: { notIn: retainedInferenceSources(task) } }, select: { id: true },
      });
      const otherUnknownWrite = await tx.learningOperatorOperation.findFirst({ where: { ownerId: actor.userId, status: { in: ['UNKNOWN', 'APPLYING'] } }, select: { id: true } });
      if (uncertainAttempt || otherUnknownWrite) throw operatorError('UNKNOWN_OUTCOME');
      if (!await readBackgroundTransportLane(tx)) throw operatorError('UNAVAILABLE', 503);
      const backgroundRevision = task.backgroundRevision + 1;
      const nextCheckpoint = checkpoint ? { ...checkpoint } : undefined;
      if (nextCheckpoint) {
        delete nextCheckpoint.pendingAiRequestId;
        if (sourceReadRetry) {
          delete nextCheckpoint.lastAction;
          delete nextCheckpoint.repeated;
        }
      }
      const updated = await tx.learningOperatorTask.update({ where: { id }, data: { status: 'QUEUED', outcome: Prisma.DbNull,
        ...(nextCheckpoint ? { checkpoint: operatorJson(nextCheckpoint) } : {}),
        backgroundRevision: { increment: 1 }, taskRevision: { increment: 1 },
        controls: operatorJson({ ...controls, [requestId]: { hash, action: 'RESUMED' } }) } });
      await enqueueBackgroundJob(tx, { kind: 'RUN_OPERATOR', targetId: task.id, targetRevision: backgroundRevision,
        writerGeneration: task.writerGeneration, profileVersion: task.profileVersion, expiresAt: task.expiresAt.toISOString(),
        traceId: safeTraceId(actor.traceId) ?? 'unknown', causationId: requestId });
      enqueued = true;
      return { task: updated, action: 'RESUMED' };
    });
    if (enqueued) this.emitJobEnqueued();
    return result;
  }

  async cleanupExpired(now = new Date(), limit = 100): Promise<{ expiredTasks: number; purgedPayloads: number; purgedMetadata: number; purgedDrafts: number; releasedSlots: number }> {
    if (!Number.isFinite(now.getTime()) || !Number.isSafeInteger(limit) || limit < 1 || limit > 1000) throw operatorError('INVALID_INPUT', 400);
    const expiredDrafts = await this.prisma.aiWorkspaceDraft.findMany({ where: { expiresAt: { lte: now } }, take: limit, select: { id: true } });
    const purgedDrafts = expiredDrafts.length ? (await this.prisma.aiWorkspaceDraft.deleteMany({
      where: { id: { in: expiredDrafts.map(row => row.id) }, expiresAt: { lte: now } },
    })).count : 0;
    return this.prisma.$transaction(async tx => {
      await operatorAdmissionLock(tx);
      const authority = await tx.aiRuntimeAuthority.findUnique({ where: { id: 'ai' } });
      if (!authority || authority.state !== 'ACTIVE' || !Number.isSafeInteger(authority.generation)) {
        return { expiredTasks: 0, purgedPayloads: 0, purgedMetadata: 0, purgedDrafts, releasedSlots: 0 };
      }
      const generation = authority.generation;
      let expiredTasks = 0, purgedPayloads = 0, purgedMetadata = 0, releasedSlots = 0;
      const expired = await tx.learningOperatorTask.findMany({ where: { writerGeneration: generation, status: { in: LIVE_OPERATOR_STATUSES }, expiresAt: { lte: now } }, take: limit });
      for (const candidate of expired) {
        const task = await lockOperatorTask(tx, candidate.id);
        if (!isLiveOperatorStatus(task.status) || task.expiresAt > now) continue;
        const op = task.currentOperationId ? await tx.learningOperatorOperation.findUnique({ where: { id: task.currentOperationId } }) : null;
        if (op && ['COMMITTED', 'CONFIRMED', 'APPLYING', 'UNKNOWN'].includes(op.status)) {
          await tx.learningOperatorTask.update({ where: { id: task.id }, data: { status: 'PARTIAL', outcome: operatorJson(op.status === 'COMMITTED'
            ? { status: 'APPLIED_UNVERIFIED', planId: op.planId } : { reason: 'UNKNOWN_OUTCOME' }),
            leaseToken: { increment: 1 }, workerSlot: null, leaseUntil: null, segmentStartedAt: null, metadataExpiresAt: this.metadataExpiry(task, now) } });
          releasedSlots += Number(task.workerSlot !== null);
          continue;
        }
        const checkpoint = isOperatorRecord(task.checkpoint) ? task.checkpoint : undefined;
        const unresolvedAttempt = await tx.learningOperatorUsageAttempt.findFirst({
          where: { taskId: task.id, status: { in: ['PENDING', 'UNKNOWN'] }, requestId: { notIn: retainedInferenceSources(task) } },
          select: { requestId: true },
        });
        if (unresolvedAttempt || typeof checkpoint?.pendingAiRequestId === 'string' || checkpoint?.pendingOwnerPrepare !== undefined) {
          await tx.learningOperatorTask.update({ where: { id: task.id }, data: { status: 'UNKNOWN',
            outcome: operatorJson({ reason: 'UNKNOWN_OUTCOME' }), leaseToken: { increment: 1 },
            workerSlot: null, leaseUntil: null, segmentStartedAt: null, metadataExpiresAt: this.metadataExpiry(task, now) } });
          releasedSlots += Number(task.workerSlot !== null);
          continue;
        }
        if (task.currentOperationId) await tx.learningOperatorOperation.updateMany({ where: { id: task.currentOperationId, status: { in: REVOCABLE_OPERATION_STATUSES } }, data: { status: 'REVOKED' } });
        await tx.learningOperatorTask.update({ where: { id: task.id }, data: { status: 'EXPIRED', leaseToken: { increment: 1 }, workerSlot: null,
          leaseUntil: null, segmentStartedAt: null, metadataExpiresAt: this.metadataExpiry(task, now) } });
        releasedSlots += Number(task.workerSlot !== null);
        expiredTasks++;
      }
      const payloadRows = await tx.learningOperatorTask.findMany({ where: {
        writerGeneration: generation, workingExpiresAt: { lte: now }, OR: [{ payload: { not: Prisma.DbNull } },
          { checkpoint: { path: ['context'], not: Prisma.AnyNull } }], workerSlot: null,
      }, take: limit });
      for (const row of payloadRows) {
        const task = await lockOperatorTask(tx, row.id);
        if (task.workingExpiresAt > now || task.workerSlot !== null) continue;
        const checkpoint = isOperatorRecord(task.checkpoint) ? task.checkpoint : undefined;
        const pending = isOperatorRecord(checkpoint?.pendingOwnerPrepare) ? checkpoint.pendingOwnerPrepare : undefined;
        const request = ownerPrepareRequestSchema.safeParse(pending?.request);
        const pendingAiRequestId = typeof checkpoint?.pendingAiRequestId === 'string' ? checkpoint.pendingAiRequestId : undefined;
        const locator = {
          ...(pendingAiRequestId ? { pendingAiRequestId } : {}),
          ...(request.success && request.data.taskId === task.id ? { expiredOwnerPrepare: {
            operationId: request.data.operationId, commandId: request.data.recipe.commandId,
            proposalRevision: request.data.proposalRevision, controlEpoch: request.data.expectedControlEpoch,
            requestHash: serviceBodyHash(request.data),
          } } : {}),
        };
        await tx.learningOperatorTask.update({ where: { id: task.id }, data: { payload: Prisma.DbNull,
          checkpoint: Object.keys(locator).length ? operatorJson(locator) : Prisma.DbNull } });
        purgedPayloads++;
      }
      const operationRows = await tx.learningOperatorOperation.findMany({ where: { task: { writerGeneration: generation, workingExpiresAt: { lte: now } },
        status: { in: ['COMMITTED', 'UNKNOWN', 'REJECTED', 'REVOKED'] }, OR: [{ payload: { not: Prisma.DbNull } }, { projection: { not: Prisma.DbNull } }] },
        take: limit, select: { id: true } });
      if (operationRows.length) {
        await tx.learningOperatorOperation.updateMany({ where: { id: { in: operationRows.map(row => row.id) } }, data: { payload: Prisma.DbNull, projection: Prisma.DbNull } });
        purgedPayloads += operationRows.length;
      }
      const metadata = await tx.learningOperatorTask.findMany({ where: { writerGeneration: generation, status: { in: TERMINAL_STATUSES }, metadataExpiresAt: { lte: now }, checkpoint: { equals: Prisma.DbNull },
        attempts: { none: { status: { in: ['PENDING', 'UNKNOWN'] } } }, operations: { none: { status: { in: [...PENDING_OPERATION_STATUSES, 'UNKNOWN'] } } } }, take: limit, select: { id: true } });
      if (metadata.length) {
        const deleted = await tx.learningOperatorTask.deleteMany({ where: { id: { in: metadata.map(row => row.id) }, writerGeneration: generation, status: { in: TERMINAL_STATUSES },
          metadataExpiresAt: { lte: now }, checkpoint: { equals: Prisma.DbNull }, attempts: { none: { status: { in: ['PENDING', 'UNKNOWN'] } } },
          operations: { none: { status: { in: [...PENDING_OPERATION_STATUSES, 'UNKNOWN'] } } } } });
        purgedMetadata = deleted.count;
      }
      return { expiredTasks, purgedPayloads, purgedMetadata, purgedDrafts, releasedSlots };
    }, { timeout: 15_000 });
  }
}
