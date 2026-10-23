import { randomUUID } from 'node:crypto';
import { Prisma } from '../generated/prisma/index.js';
import type { LearningOperatorTask } from '../generated/prisma/index.js';
import { cancelOperatorTaskInputSchema, confirmOperatorTaskInputSchema, respondOperatorTaskInputSchema,
  reviseOperatorProposalInputSchema, startOperatorTaskInputSchema } from '@lms/types';
import { PrismaService } from '../prisma/prisma.service.js';
import { PersonalRoadmapError, personalFingerprint } from '../roadmap/personal-roadmap-command.js';

export const LIVE_OPERATOR_STATUSES = ['QUEUED', 'RUNNING', 'WAITING_INPUT', 'WAITING_CONFIRMATION', 'APPLY_QUEUED', 'VERIFYING'];
export const operatorRequestHash = personalFingerprint;
export const isLiveOperatorStatus = (status: string) => LIVE_OPERATOR_STATUSES.includes(status);
export const operatorJson = (value: unknown) => value as Prisma.InputJsonValue;
export const operatorError = (reason: string, status = 409) => new PersonalRoadmapError(reason, status, reason);
const TERMINAL_STATUSES = ['COMPLETED', 'PARTIAL', 'FAILED', 'CANCELLED', 'EXPIRED'];
const PENDING_OPERATION_STATUSES = ['DRAFT', 'CONFIRMED', 'APPLYING'];

export function maskOperatorGoal(value: string): string {
  return value
    .replace(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/giu, '[email]')
    .replace(/\b(?:bearer\s+)?(?:sk-[A-Z0-9_-]{12,}|gsk_[A-Z0-9_-]{20,}|AIza[A-Z0-9_-]{20,}|gh[pousr]_[A-Z0-9]{20,}|xox[baprs]-[A-Z0-9-]{12,})\b/giu, '[token]')
    .replace(/\b(?:password|passwd|api[_ -]?key|access[_ -]?token|secret)\s*[:=]\s*[^\s,;]+/giu, '[credential]')
    .replace(/\+?\d[\d ().-]{7,}\d/gu, '[phone]');
}

export interface TaskPolicy {
  enabled: boolean; allowApply: boolean; version: string; manifestVersion: string; profileVersion: string;
  allowedActors: readonly string[]; manifestIds: readonly string[];
  maxLiveTasks: number; maxActorTasks: number; maxSlots: number;
  taskTtlMs: number; workingTtlMs: number; metadataTtlMs: number;
  maxActiveMs: number; maxCalls: number; maxTools: number; leaseMs: number;
  evaluationProfile?: { mode: 'DETERMINISTIC' | 'AI_WORKFLOW'; batchId: string; batchStartDay: Date; profileVersion: string; allowedActors: readonly string[] };
  providerEnabled?: boolean;
  fixtureTextHashes?: readonly string[];
  provider?: { termsVersion: string; profileVersion: string };
}
export interface TaskActor { userId: string; userRole: string; traceId: string }
export interface OperatorLease { taskId: string; ownerId: string; leaseToken: number; workerSlot: number; executionMode?: string }

/** All admission/slot changes share one lock; owner commits only take task/operation locks. */
export async function operatorAdmissionLock(tx: Prisma.TransactionClient) {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('learning-operator:admission:v1'))`;
}
export async function lockOperatorTask(tx: Prisma.TransactionClient, taskId: string) {
  await tx.$queryRaw`SELECT id FROM learning_operator_tasks WHERE id = ${taskId} FOR UPDATE`;
  const task = await tx.learningOperatorTask.findUnique({ where: { id: taskId } });
  if (!task) throw operatorError('NOT_FOUND', 404);
  return task;
}
export function assertOperatorLease(task: LearningOperatorTask, lease: OperatorLease, now = new Date()) {
  if (![1, 2].includes(task.workerSlot ?? 0) || task.ownerId !== lease.ownerId || task.leaseToken !== lease.leaseToken || task.workerSlot !== lease.workerSlot
    || lease.executionMode !== undefined && task.executionMode !== lease.executionMode
    || !task.leaseUntil || task.leaseUntil <= now || !isLiveOperatorStatus(task.status) || task.expiresAt <= now) throw operatorError('STALE_TASK');
}

export class OperatorTaskService {
  constructor(readonly prisma: PrismaService, readonly policy: TaskPolicy) {}

  private metadataExpiry(task: LearningOperatorTask, now: Date) {
    if (this.policy.metadataTtlMs > 0) return new Date(now.getTime() + this.policy.metadataTtlMs);
    const retentionMs = this.policy.metadataTtlMs || Math.max(0, task.metadataExpiresAt.getTime() - task.expiresAt.getTime());
    return new Date(Math.max(task.metadataExpiresAt.getTime(), now.getTime() + retentionMs));
  }

  private assertLearner(actor: TaskActor) {
    if (!['learner', 'student'].includes(actor.userRole.toLowerCase())) throw operatorError('OUTSIDE_SCOPE', 403);
  }

  private assertAdmission(actor: TaskActor) {
    if (!this.policy.enabled || !this.policy.allowedActors.includes(actor.userId)) throw operatorError('UNAVAILABLE', 503);
    const evaluation = this.policy.evaluationProfile;
    if (this.policy.providerEnabled === false && evaluation?.mode !== 'DETERMINISTIC') throw operatorError('UNAVAILABLE', 503);
    if (evaluation && (evaluation.profileVersion !== this.policy.profileVersion || !evaluation.batchId.trim()
      || !Number.isFinite(evaluation.batchStartDay.getTime()) || !evaluation.allowedActors.includes(actor.userId)
      || evaluation.mode === 'AI_WORKFLOW' && !this.policy.providerEnabled)) throw operatorError('UNAVAILABLE', 503);
  }

  async start(actor: TaskActor, input: { requestId: string; kind: string; goal?: string; consent?: unknown; sourceTaskId?: string }) {
    const parsed = startOperatorTaskInputSchema.safeParse(input);
    if (!parsed.success) throw operatorError('INVALID_INPUT', 400);
    this.assertLearner(actor);
    const taskInput = parsed.data;
    const hash = operatorRequestHash(taskInput);
    const storedInput = taskInput.kind === 'GOAL_TO_SKILLS' ? { ...taskInput, goal: maskOperatorGoal(taskInput.goal) } : taskInput;
    const evaluation = this.policy.evaluationProfile;
    return this.prisma.$transaction(async tx => {
      await operatorAdmissionLock(tx);
      const prior = await tx.learningOperatorTask.findUnique({ where: { ownerId_requestId: { ownerId: actor.userId, requestId: input.requestId } } });
      if (prior) {
        if (prior.requestHash !== hash) throw operatorError('REQUEST_MISMATCH');
        return prior;
      }
      this.assertAdmission(actor);
      if (taskInput.kind === 'GOAL_TO_SKILLS' && this.policy.fixtureTextHashes
        && !this.policy.fixtureTextHashes.includes(personalFingerprint(taskInput.goal))) throw operatorError('OUTSIDE_SCOPE', 403);
      if (taskInput.kind === 'GOAL_TO_SKILLS' && taskInput.consent.profileVersion !== this.policy.profileVersion) throw operatorError('CONSENT_STALE');
      if (taskInput.kind === 'GOAL_TO_SKILLS' && this.policy.providerEnabled === false && evaluation?.mode === 'DETERMINISTIC'
        && taskInput.consent.termsVersion !== this.policy.version) throw operatorError('CONSENT_STALE');
      const now = new Date();
      // Expiry is fenced before admission, never by GET. Payload expiry is independent.
      const expired = await tx.learningOperatorTask.findMany({ where: { status: { in: LIVE_OPERATOR_STATUSES }, expiresAt: { lte: now } }, take: this.policy.maxLiveTasks });
      for (const candidate of expired) {
        const task = await lockOperatorTask(tx, candidate.id);
        if (!isLiveOperatorStatus(task.status) || task.expiresAt > now) continue;
        const op = task.currentOperationId ? await tx.learningOperatorOperation.findUnique({ where: { id: task.currentOperationId } }) : null;
        if (op?.status === 'COMMITTED') {
          await tx.learningOperatorTask.update({ where: { id: task.id }, data: { status: 'PARTIAL', outcome: operatorJson({ status: 'APPLIED_UNVERIFIED', planId: op.planId }),
            leaseToken: { increment: 1 }, workerSlot: null, leaseUntil: null, segmentStartedAt: null, metadataExpiresAt: this.metadataExpiry(task, now) } });
          continue;
        }
        if (task.currentOperationId) await tx.learningOperatorOperation.updateMany({ where: { id: task.currentOperationId, status: { in: PENDING_OPERATION_STATUSES } }, data: { status: 'REVOKED' } });
        await tx.learningOperatorTask.update({ where: { id: task.id }, data: { status: 'EXPIRED', leaseToken: { increment: 1 }, workerSlot: null,
          leaseUntil: null, segmentStartedAt: null, metadataExpiresAt: this.metadataExpiry(task, now) } });
      }
      const live = { status: { in: LIVE_OPERATOR_STATUSES } };
      if (await tx.learningOperatorTask.count({ where: live }) >= this.policy.maxLiveTasks
        || await tx.learningOperatorTask.count({ where: { ...live, ownerId: actor.userId } }) >= this.policy.maxActorTasks) throw operatorError('BUSY', 429);
      if (taskInput.kind === 'ARCHIVE_CREATED_PLAN') {
        const source = await tx.learningOperatorTask.findFirst({ where: { id: taskInput.sourceTaskId, ownerId: actor.userId } });
        const op = source?.currentOperationId ? await tx.learningOperatorOperation.findUnique({ where: { id: source.currentOperationId } }) : null;
        if (!op?.proof || op.kind !== 'GOAL_TO_SKILLS' || op.status !== 'COMMITTED') throw operatorError('NOT_FOUND', 404);
      }
      return tx.learningOperatorTask.create({ data: {
        id: randomUUID(), ownerId: actor.userId, requestId: taskInput.requestId, requestHash: hash, kind: taskInput.kind,
        payload: operatorJson(storedInput), policyVersion: this.policy.version, manifestVersion: this.policy.manifestVersion,
        profileVersion: this.policy.profileVersion, consentVersion: taskInput.kind === 'GOAL_TO_SKILLS' ? taskInput.consent.termsVersion : this.policy.version,
        executionMode: evaluation?.mode ?? 'OPERATOR', evalBatchId: evaluation?.batchId ?? null,
        evalBatchStartDay: evaluation?.batchStartDay ?? null,
        expiresAt: new Date(now.getTime() + this.policy.taskTtlMs), workingExpiresAt: new Date(now.getTime() + this.policy.workingTtlMs),
        metadataExpiresAt: new Date(now.getTime() + this.policy.taskTtlMs + this.policy.metadataTtlMs),
      } });
    }, { timeout: 15_000 });
  }

  async get(actor: TaskActor, id: string) {
    const task = await this.prisma.learningOperatorTask.findFirst({ where: { id, ownerId: actor.userId } });
    if (!task) throw operatorError('NOT_FOUND', 404);
    return task;
  }

  async getByRequestId(actor: TaskActor, requestId: string) {
    const task = await this.prisma.learningOperatorTask.findUnique({ where: { ownerId_requestId: { ownerId: actor.userId, requestId } } });
    if (!task) throw operatorError('NOT_FOUND', 404);
    return task;
  }

  async claim(): Promise<OperatorLease | null> {
    if (!this.policy.enabled) return null;
    return this.prisma.$transaction(async tx => {
      await operatorAdmissionLock(tx);
      const now = new Date();
      const expired = await tx.learningOperatorTask.findMany({ where: { status: { in: LIVE_OPERATOR_STATUSES }, expiresAt: { lte: now } }, take: this.policy.maxLiveTasks });
      for (const candidate of expired) {
        const task = await lockOperatorTask(tx, candidate.id);
        if (!isLiveOperatorStatus(task.status) || task.expiresAt > now) continue;
        const op = task.currentOperationId ? await tx.learningOperatorOperation.findUnique({ where: { id: task.currentOperationId } }) : null;
        if (op?.status === 'COMMITTED') {
          await tx.learningOperatorTask.update({ where: { id: task.id }, data: { status: 'PARTIAL', outcome: operatorJson({ status: 'APPLIED_UNVERIFIED', planId: op.planId }),
            leaseToken: { increment: 1 }, workerSlot: null, leaseUntil: null, segmentStartedAt: null, metadataExpiresAt: this.metadataExpiry(task, now) } });
          continue;
        }
        if (task.currentOperationId) await tx.learningOperatorOperation.updateMany({ where: { id: task.currentOperationId, status: { in: PENDING_OPERATION_STATUSES } }, data: { status: 'REVOKED' } });
        await tx.learningOperatorTask.update({ where: { id: task.id }, data: { status: 'EXPIRED', leaseToken: { increment: 1 }, workerSlot: null,
          leaseUntil: null, segmentStartedAt: null, metadataExpiresAt: this.metadataExpiry(task, now) } });
      }
      const stale = await tx.learningOperatorTask.findMany({ where: { workerSlot: { not: null }, leaseUntil: { lte: now } }, take: 2 });
      for (const candidate of stale) {
        const task = await lockOperatorTask(tx, candidate.id);
        if (!task.workerSlot || !task.leaseUntil || task.leaseUntil > now) continue;
        const elapsed = task.segmentStartedAt ? Math.max(0, now.getTime() - task.segmentStartedAt.getTime()) : 0;
        const activeUsedMs = Math.min(this.policy.maxActiveMs, task.activeUsedMs + elapsed);
        const exhausted = activeUsedMs >= this.policy.maxActiveMs || !task.currentOperationId && (task.decisionCount >= this.policy.maxCalls || task.toolCount >= this.policy.maxTools);
        const op = task.currentOperationId ? await tx.learningOperatorOperation.findUnique({ where: { id: task.currentOperationId } }) : null;
        const committed = op?.status === 'COMMITTED';
        const terminal = task.expiresAt <= now || exhausted && !committed;
        if (terminal && task.currentOperationId) await tx.learningOperatorOperation.updateMany({ where: { id: task.currentOperationId, status: { in: PENDING_OPERATION_STATUSES } }, data: { status: 'REVOKED' } });
        await tx.learningOperatorTask.update({ where: { id: task.id }, data: { workerSlot: null, leaseUntil: null,
          leaseToken: { increment: 1 }, activeUsedMs, segmentStartedAt: null,
          status: committed ? 'VERIFYING' : task.expiresAt <= now ? 'EXPIRED' : exhausted ? 'FAILED' : task.currentOperationId ? 'VERIFYING' : 'QUEUED',
          ...(terminal ? { metadataExpiresAt: this.metadataExpiry(task, now) } : {}),
          ...(committed ? { outcome: operatorJson({ status: 'APPLIED_UNVERIFIED', planId: op?.planId }) }
            : exhausted && task.expiresAt > now ? { outcome: operatorJson({ reason: 'QUOTA_EXCEEDED' }) } : {}) } });
      }
      const busy = await tx.learningOperatorTask.findMany({ where: { workerSlot: { not: null } }, select: { workerSlot: true } });
      const slot = Array.from({ length: this.policy.maxSlots }, (_, i) => i + 1).find(i => !busy.some(t => t.workerSlot === i));
      if (!slot) return null;
      const task = await tx.learningOperatorTask.findFirst({ where: { workerSlot: null, expiresAt: { gt: now },
        status: { in: ['QUEUED', 'APPLY_QUEUED', 'VERIFYING'] } },
        orderBy: [{ acceptedAt: 'asc' }, { id: 'asc' }] });
      if (!task) return null;
      const row = await tx.learningOperatorTask.update({ where: { id: task.id }, data: {
        status: task.status === 'QUEUED' ? 'RUNNING' : task.status, workerSlot: slot, leaseToken: { increment: 1 },
        segmentStartedAt: now, heartbeatAt: now, leaseUntil: new Date(now.getTime() + this.policy.leaseMs),
      } });
      return { taskId: row.id, ownerId: row.ownerId, leaseToken: row.leaseToken, workerSlot: slot, executionMode: row.executionMode };
    });
  }

  async updateLease(lease: OperatorLease, data: Prisma.LearningOperatorTaskUpdateInput, release = false) {
    return this.prisma.$transaction(async tx => {
      if (release) await operatorAdmissionLock(tx);
      const task = await lockOperatorTask(tx, lease.taskId);
      const now = new Date(); assertOperatorLease(task, lease, now);
      const elapsed = task.segmentStartedAt ? Math.max(0, now.getTime() - task.segmentStartedAt.getTime()) : 0;
      const nextStatus = typeof data.status === 'string' ? data.status : undefined;
      if (nextStatus && TERMINAL_STATUSES.includes(nextStatus) && task.currentOperationId) {
        await tx.learningOperatorOperation.updateMany({ where: { id: task.currentOperationId, status: { in: PENDING_OPERATION_STATUSES } }, data: { status: 'REVOKED' } });
      }
      return tx.learningOperatorTask.update({ where: { id: task.id }, data: { ...data,
        ...(nextStatus && TERMINAL_STATUSES.includes(nextStatus) ? { metadataExpiresAt: this.metadataExpiry(task, now) } : {}),
        ...(release ? { workerSlot: null, leaseUntil: null, segmentStartedAt: null, activeUsedMs: Math.min(this.policy.maxActiveMs, task.activeUsedMs + elapsed) }
          : { heartbeatAt: now, leaseUntil: new Date(now.getTime() + this.policy.leaseMs) }) } });
    });
  }

  async control(actor: TaskActor, id: string, requestId: string, input: Record<string, unknown>, action: 'input' | 'proposal' | 'confirm' | 'cancel') {
    const schema = action === 'input' ? respondOperatorTaskInputSchema : action === 'proposal' ? reviseOperatorProposalInputSchema
      : action === 'confirm' ? confirmOperatorTaskInputSchema : cancelOperatorTaskInputSchema;
    if (Object.hasOwn(input, 'requestId') && input.requestId !== requestId) throw operatorError('INVALID_INPUT', 400);
    const parsed = schema.safeParse({ ...input, requestId });
    if (!parsed.success) throw operatorError('INVALID_INPUT', 400);
    const validInput = parsed.data as Record<string, unknown>;
    if (this.policy.fixtureTextHashes && ['answer', 'title'].some(key => typeof validInput[key] === 'string'
      && !this.policy.fixtureTextHashes!.includes(personalFingerprint(validInput[key])))) throw operatorError('OUTSIDE_SCOPE', 403);
    const hash = operatorRequestHash({ action, input: validInput });
    const storedInput = action === 'input' ? { ...validInput, answer: maskOperatorGoal(String(validInput.answer)) } : validInput;
    return this.prisma.$transaction(async tx => {
      await operatorAdmissionLock(tx);
      const task = await lockOperatorTask(tx, id);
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
        const committed = task.currentOperationId ? await tx.learningOperatorOperation.findUnique({ where: { id: task.currentOperationId } }) : null;
        const storedControls = operatorJson({ ...controls, __cancel: { hash, requestId } });
        if (committed?.status === 'COMMITTED' || TERMINAL_STATUSES.includes(task.status)) {
          if (committed && committed.status !== 'COMMITTED') await tx.learningOperatorOperation.updateMany({ where: { id: committed.id, status: { in: PENDING_OPERATION_STATUSES } }, data: { status: 'REVOKED' } });
          if (committed?.status === 'COMMITTED' && task.status !== 'COMPLETED') return tx.learningOperatorTask.update({ where: { id }, data: {
            controls: storedControls, status: 'PARTIAL', outcome: operatorJson({ status: 'APPLIED_UNVERIFIED', planId: committed.planId }),
            taskRevision: { increment: 1 }, leaseToken: { increment: 1 }, workerSlot: null, leaseUntil: null, segmentStartedAt: null,
            metadataExpiresAt: this.metadataExpiry(task, new Date()),
          } });
          return tx.learningOperatorTask.update({ where: { id }, data: { controls: storedControls } });
        }
        if (task.currentOperationId) await tx.learningOperatorOperation.updateMany({ where: { id: task.currentOperationId, status: { not: 'COMMITTED' } }, data: { status: 'REVOKED' } });
        const now = new Date();
        return tx.learningOperatorTask.update({ where: { id }, data: { status: 'CANCELLED', controls: storedControls,
          leaseToken: { increment: 1 }, workerSlot: null, leaseUntil: null, segmentStartedAt: null, taskRevision: { increment: 1 },
          metadataExpiresAt: this.metadataExpiry(task, now) } });
      }
      if (!this.policy.enabled || task.expiresAt <= new Date()) throw operatorError('EXPIRED');
      if (task.taskRevision !== validInput.expectedTaskRevision) throw operatorError('STALE_TASK');
      const controlCount = Object.keys(controls).filter(key => key !== '__cancel').length;
      if (action !== 'confirm' && controlCount >= 32) throw operatorError('QUOTA_EXCEEDED', 429);
      const now = new Date();
      if (action === 'confirm') {
        if (!this.policy.allowApply || task.status !== 'WAITING_CONFIRMATION') throw operatorError('STALE_PROPOSAL');
        const op = await tx.learningOperatorOperation.findFirst({ where: { id: String(validInput.operationId), taskId: id, ownerId: actor.userId } });
        if (!op || op.status !== 'DRAFT' || op.proposalRevision !== validInput.proposalRevision || op.recipeHash !== validInput.recipeHash || op.effectiveHash !== validInput.effectiveHash) throw operatorError('STALE_PROPOSAL');
        await tx.learningOperatorOperation.update({ where: { id: op.id }, data: { status: 'CONFIRMED', grantAt: now,
          grantExpiresAt: task.expiresAt, grantFence: task.taskRevision + 1, grantPolicy: this.policy.version } });
      } else {
        if (!['WAITING_INPUT', 'WAITING_CONFIRMATION'].includes(task.status)) throw operatorError('STALE_TASK');
        const old = (task.payload ?? {}) as Record<string, unknown>;
        const answers = Array.isArray(old.answers) ? old.answers : [];
        if (JSON.stringify([...answers, storedInput]).length > 8000) throw operatorError('INVALID_INPUT', 400);
        if (task.currentOperationId) await tx.learningOperatorOperation.updateMany({ where: { id: task.currentOperationId, status: 'DRAFT' }, data: { status: 'REJECTED' } });
      }
      return tx.learningOperatorTask.update({ where: { id }, data: { status: action === 'confirm' ? 'APPLY_QUEUED' : 'QUEUED',
        taskRevision: { increment: 1 }, controls: operatorJson({ ...controls, [requestId]: { hash } }),
        ...(action !== 'confirm' ? { currentOperationId: null, payload: operatorJson({ ...(task.payload as object),
          answers: [...(((task.payload as Record<string, unknown>)?.answers as unknown[]) ?? []), storedInput] }),
          workingExpiresAt: new Date(now.getTime() + this.policy.workingTtlMs) } : {}) } });
    });
  }

  async cleanupExpired(now = new Date(), limit = 100): Promise<{ expiredTasks: number; purgedPayloads: number; purgedMetadata: number; releasedSlots: number }> {
    if (!Number.isFinite(now.getTime()) || !Number.isSafeInteger(limit) || limit < 1 || limit > 1000) throw operatorError('INVALID_INPUT', 400);
    return this.prisma.$transaction(async tx => {
      await operatorAdmissionLock(tx);
      let expiredTasks = 0, purgedPayloads = 0, purgedMetadata = 0, releasedSlots = 0;
      const expiredAttempts = await tx.learningOperatorUsageAttempt.findMany({ where: { status: 'PENDING', deadlineAt: { lte: now } },
        take: limit, select: { id: true, taskId: true } });
      for (const attempt of expiredAttempts) {
        await lockOperatorTask(tx, attempt.taskId);
        await tx.learningOperatorUsageAttempt.updateMany({ where: { id: attempt.id, status: 'PENDING', deadlineAt: { lte: now } },
          data: { status: 'UNKNOWN', outcome: 'DISPATCH_DEADLINE_EXPIRED', settledAt: now } });
      }
      const expired = await tx.learningOperatorTask.findMany({ where: { status: { in: LIVE_OPERATOR_STATUSES }, expiresAt: { lte: now } }, take: limit });
      for (const candidate of expired) {
        const task = await lockOperatorTask(tx, candidate.id);
        if (!isLiveOperatorStatus(task.status) || task.expiresAt > now) continue;
        const op = task.currentOperationId ? await tx.learningOperatorOperation.findUnique({ where: { id: task.currentOperationId } }) : null;
        if (op?.status === 'COMMITTED') {
          await tx.learningOperatorTask.update({ where: { id: task.id }, data: { status: 'PARTIAL', outcome: operatorJson({ status: 'APPLIED_UNVERIFIED', planId: op.planId }),
            leaseToken: { increment: 1 }, workerSlot: null, leaseUntil: null, segmentStartedAt: null, metadataExpiresAt: this.metadataExpiry(task, now) } });
          releasedSlots += Number(task.workerSlot !== null);
          continue;
        }
        if (task.currentOperationId) await tx.learningOperatorOperation.updateMany({ where: { id: task.currentOperationId, status: { in: PENDING_OPERATION_STATUSES } }, data: { status: 'REVOKED' } });
        await tx.learningOperatorTask.update({ where: { id: task.id }, data: { status: 'EXPIRED', leaseToken: { increment: 1 }, workerSlot: null,
          leaseUntil: null, segmentStartedAt: null, metadataExpiresAt: this.metadataExpiry(task, now) } });
        releasedSlots += Number(task.workerSlot !== null);
        expiredTasks++;
      }
      const payloadRows = await tx.learningOperatorTask.findMany({ where: { workingExpiresAt: { lte: now }, OR: [{ payload: { not: Prisma.DbNull } }, { checkpoint: { not: Prisma.DbNull } }] }, take: limit, select: { id: true } });
      if (payloadRows.length) {
        await tx.learningOperatorTask.updateMany({ where: { id: { in: payloadRows.map(row => row.id) } }, data: { payload: Prisma.DbNull, checkpoint: Prisma.DbNull } });
        purgedPayloads += payloadRows.length;
      }
      const operationRows = await tx.learningOperatorOperation.findMany({ where: { task: { workingExpiresAt: { lte: now } },
        status: { in: ['COMMITTED', 'UNKNOWN', 'REJECTED', 'REVOKED'] }, OR: [{ payload: { not: Prisma.DbNull } }, { projection: { not: Prisma.DbNull } }] },
        take: limit, select: { id: true } });
      if (operationRows.length) {
        await tx.learningOperatorOperation.updateMany({ where: { id: { in: operationRows.map(row => row.id) } }, data: { payload: Prisma.DbNull, projection: Prisma.DbNull } });
        purgedPayloads += operationRows.length;
      }
      const metadata = await tx.learningOperatorTask.findMany({ where: { status: { in: TERMINAL_STATUSES }, metadataExpiresAt: { lte: now },
        attempts: { none: { status: { in: ['PENDING', 'UNKNOWN'] } } }, operations: { none: { status: { in: [...PENDING_OPERATION_STATUSES, 'UNKNOWN'] } } } }, take: limit, select: { id: true } });
      if (metadata.length) {
        const deleted = await tx.learningOperatorTask.deleteMany({ where: { id: { in: metadata.map(row => row.id) }, status: { in: TERMINAL_STATUSES },
          metadataExpiresAt: { lte: now }, attempts: { none: { status: { in: ['PENDING', 'UNKNOWN'] } } },
          operations: { none: { status: { in: [...PENDING_OPERATION_STATUSES, 'UNKNOWN'] } } } } });
        purgedMetadata = deleted.count;
      }
      return { expiredTasks, purgedPayloads, purgedMetadata, releasedSlots };
    }, { timeout: 15_000 });
  }
}
