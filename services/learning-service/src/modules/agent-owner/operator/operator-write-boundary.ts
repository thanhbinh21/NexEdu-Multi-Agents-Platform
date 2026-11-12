import { operatorActorAllowed } from './operator-task.service.js';
import type { LearningOperatorOperation, Prisma } from '../../../generated/prisma/index.js';
import type { OperatorReadbackOutcome } from '@lms/types';
import type { PrismaService } from '../../../prisma/prisma.service.js';
import { personalCommandHash, personalFingerprint, type CommandAck, type PersonalCommandBoundary } from '../../roadmap-knowledge/roadmap/personal-roadmap-command.js';
import type { PersonalRoadmapService, OwnerArchivePreparation } from '../../roadmap-knowledge/roadmap/personal-roadmap.service.js';
import type { PreparedSkillsCreate, SkillsCreateRecipe } from '../../roadmap-knowledge/roadmap/personal-roadmap-skills.js';
import { assertOperatorLease, lockOperatorTask, operatorError, operatorJson, type OperatorLease, type TaskActor, type TaskPolicy } from './operator-task.service.js';

export interface OperatorProof {
  ownerId: string; taskId?: string; operationId?: string; planId: string; planRevision: number; progressRevision: number;
  title: string; status: string; documentHash: string; initStateHash: string;
  recipeHash?: string; effectiveHash?: string; payloadHash?: string; commandId?: string; sourceRoadmapId?: string | null;
}
type VerificationSnapshot = { ownerId: string; planId: string; title: string; status: string; planRevision: number;
  document: unknown; learningState: unknown; progressRevision: number; sourceRoadmapId: string | null };

export function verifyOperatorSnapshot(proof: OperatorProof | null, current: VerificationSnapshot): OperatorReadbackOutcome {
  if (!proof) return { kind: 'APPLIED_UNVERIFIED', reason: 'MISSING_COMMIT_PROOF', planId: current.planId, currentRevision: current.planRevision };
  if (proof.ownerId !== current.ownerId || proof.planId !== current.planId || current.planRevision < proof.planRevision) return {
    kind: 'INTEGRITY_FAILURE', reason: 'IDENTITY_OR_REVISION_MISMATCH', planId: current.planId,
    committedRevision: proof.planRevision, currentRevision: current.planRevision,
  };
  if (current.planRevision > proof.planRevision) return { kind: 'APPLIED_THEN_CHANGED', reason: 'LATER_DOCUMENT_REVISION', planId: current.planId,
    committedRevision: proof.planRevision, currentRevision: current.planRevision };
  const sourceChanged = Object.prototype.hasOwnProperty.call(proof, 'sourceRoadmapId')
    ? current.sourceRoadmapId !== proof.sourceRoadmapId : current.sourceRoadmapId !== null;
  if (current.title !== proof.title || current.status !== proof.status
    || sourceChanged || personalFingerprint(current.document) !== proof.documentHash) return {
    kind: 'INTEGRITY_FAILURE', reason: 'DOCUMENT_MISMATCH', planId: current.planId,
    committedRevision: proof.planRevision, currentRevision: current.planRevision,
  };
  if (personalFingerprint(current.learningState) !== proof.initStateHash) {
    return current.progressRevision > proof.progressRevision
      ? { kind: 'APPLIED_THEN_LEARNING_CHANGED', reason: 'LATER_LEARNING_EPOCH', planId: current.planId, committedRevision: proof.planRevision, currentRevision: current.planRevision }
      : { kind: 'INTEGRITY_FAILURE', reason: 'LOCAL_STATE_MISMATCH', planId: current.planId, committedRevision: proof.planRevision, currentRevision: current.planRevision };
  }
  return { kind: 'COMPLETE', reason: 'OWNER_READBACK_VERIFIED', planId: current.planId,
    committedRevision: proof.planRevision, currentRevision: current.planRevision };
}

export class OperatorWriteBoundary {
  constructor(readonly prisma: PrismaService, readonly owner: PersonalRoadmapService, readonly policy: TaskPolicy,
    readonly assertActive: (actor: TaskActor) => Promise<void>) {}

  private async operation(actor: TaskActor, taskId: string, operationId: string) {
    const op = await this.prisma.learningOperatorOperation.findFirst({ where: { id: operationId, taskId, ownerId: actor.userId } });
    if (!op) throw operatorError('NOT_FOUND', 404);
    return op;
  }

  async execute(actor: TaskActor, taskId: string, operationId: string, lease: OperatorLease): Promise<CommandAck> {
    const op = await this.operation(actor, taskId, operationId);
    await this.assertActive(actor);
    // Receipt resolution precedes source/config access and survives payload expiry.
    if (op.receiptKey) {
      const receipt = await this.owner.lookupPersonalReceipt(actor.userId, op.commandId, op.receiptKey);
      if (receipt) return receipt;
    }
    if (!op.payload) throw operatorError('EXPIRED');
    const authorize = async (tx: Prisma.TransactionClient, effectiveHash: string, recipeHash: string) => {
      const task = await lockOperatorTask(tx, taskId); assertOperatorLease(task, lease);
      if (task.activeUsedMs + (task.segmentStartedAt ? Date.now() - task.segmentStartedAt.getTime() : 0) >= this.policy.maxActiveMs) throw operatorError('QUOTA_EXCEEDED', 429);
      await tx.$queryRaw`SELECT id FROM learning_operator_operations WHERE id = ${operationId} FOR UPDATE`;
      const current = await tx.learningOperatorOperation.findUnique({ where: { id: operationId } });
      if (!this.policy.enabled || !this.policy.allowApply || !operatorActorAllowed(this.policy, actor.userId)
        || task.policyVersion !== this.policy.version || task.manifestVersion !== this.policy.manifestVersion
        || task.profileVersion !== this.policy.profileVersion) throw operatorError('CONSENT_STALE');
      if (!current || current.ownerId !== actor.userId || task.ownerId !== actor.userId || current.taskId !== taskId
        || task.currentOperationId !== current.id || task.status !== 'APPLY_QUEUED'
        || current.status !== 'CONFIRMED' || !current.grantAt || !current.grantExpiresAt || current.grantExpiresAt <= new Date()
        || current.grantFence !== task.taskRevision || current.grantPolicy !== this.policy.version
        || current.recipeHash !== recipeHash || current.effectiveHash !== effectiveHash) throw operatorError('STALE_PROPOSAL');
      await tx.learningOperatorOperation.update({ where: { id: operationId }, data: { status: 'APPLYING' } });
    };
    const afterReceipt = async (tx: Prisma.TransactionClient, ack: CommandAck, prepared: PreparedSkillsCreate | OwnerArchivePreparation) => {
      const plan = await tx.personalRoadmap.findFirst({ where: { id: ack.planId, ownerId: actor.userId } });
      if (!plan) throw operatorError('INTEGRITY_FAILURE');
      const progress = await tx.roadmapProgressState.findUnique({ where: { userId: actor.userId } });
      const payloadHash = personalCommandHash(actor.userId, op.kind === 'GOAL_TO_SKILLS' ? 'CREATE' : 'ARCHIVE', op.kind === 'GOAL_TO_SKILLS' ? null : plan.id, op.payload);
      const proof: OperatorProof = { ownerId: actor.userId, taskId, operationId, planId: plan.id, planRevision: ack.revision,
        progressRevision: progress?.revision ?? 0, title: plan.title, status: plan.status,
        documentHash: personalFingerprint(plan.document), initStateHash: personalFingerprint(plan.learningState),
        recipeHash: op.recipeHash, effectiveHash: op.effectiveHash, commandId: op.commandId, payloadHash };
      if ('projection' in prepared && (personalFingerprint({ sourceFingerprint: prepared.sourceFingerprint, projection: {
        title: plan.title, status: plan.status, revision: plan.revision, sourceRoadmapId: plan.sourceRoadmapId,
        document: plan.document, learningState: plan.learningState } }) !== prepared.effectiveHash)) throw operatorError('INTEGRITY_FAILURE');
      await tx.learningOperatorOperation.update({ where: { id: operationId }, data: {
        status: 'COMMITTED', grantAt: null, grantExpiresAt: null, planId: plan.id, receiptKey: payloadHash, proof: operatorJson(proof) } });
    };
    if (op.kind === 'GOAL_TO_SKILLS') {
      const recipe = op.payload as unknown as SkillsCreateRecipe;
      if (!Array.isArray(recipe.skills) || recipe.skills.length < 1 || recipe.skills.length > 3
        || recipe.skills.some(skill => skill.catalogRef?.kind !== 'ROADMAP')) throw operatorError('OUTSIDE_SCOPE');
      const boundary: PersonalCommandBoundary<PreparedSkillsCreate> = {
        beforeTransaction: () => this.assertActive(actor),
        authorize: (tx, prepared) => authorize(tx, prepared.effectiveHash, prepared.recipeHash), afterReceipt,
      };
      return this.owner.createSkillsWithBoundary(actor.userId, recipe, boundary);
    }
    if (op.kind !== 'ARCHIVE_CREATED_PLAN' || !op.planId) throw operatorError('OUTSIDE_SCOPE');
    const archivePlanId = op.planId;
    const reviewedStateHash = (op.projection as { reviewedStateHash?: unknown } | null)?.reviewedStateHash;
    if (typeof reviewedStateHash !== 'string' || !/^[a-f0-9]{64}$/u.test(reviewedStateHash)) throw operatorError('STALE_PROPOSAL');
    return this.owner.archiveWithBoundary(actor.userId, op.planId, op.payload, {
      beforeTransaction: () => this.assertActive(actor),
      authorize: async (tx, prepared) => {
        await authorize(tx, personalFingerprint({ ...prepared, reviewedStateHash, status: 'ARCHIVED', revision: prepared.revision + 1 }), personalFingerprint(op.payload));
        // Match native progress -> plan lock order while binding both revision planes.
        await tx.roadmapProgressState.upsert({ where: { userId: actor.userId }, create: { userId: actor.userId, revision: 0 }, update: {} });
        await tx.$queryRaw`SELECT user_id FROM roadmap_progress_states WHERE user_id = ${actor.userId} FOR UPDATE`;
        await tx.$queryRaw`SELECT id FROM personal_roadmaps WHERE id = ${archivePlanId} AND owner_id = ${actor.userId} FOR UPDATE`;
        const plan = await tx.personalRoadmap.findFirst({ where: { id: archivePlanId, ownerId: actor.userId } });
        const progress = await tx.roadmapProgressState.findUnique({ where: { userId: actor.userId } });
        if (!plan || personalFingerprint({ document: plan.document, learningState: plan.learningState, progressRevision: progress?.revision ?? 0 }) !== reviewedStateHash) {
          throw operatorError('STALE_PROPOSAL');
        }
      },
      afterReceipt,
    });
  }

  async verify(actor: TaskActor, taskId: string, operationId: string): Promise<OperatorReadbackOutcome> {
    const op = await this.operation(actor, taskId, operationId);
    if (!op.receiptKey || !op.planId) return { kind: 'UNKNOWN', reason: 'NO_OWNER_RECEIPT' };
    const receipt = await this.owner.lookupPersonalReceipt(actor.userId, op.commandId, op.receiptKey);
    if (!receipt) return { kind: 'INTEGRITY_FAILURE', reason: 'PROOF_WITHOUT_RECEIPT' };
    const proof = op.proof as unknown as OperatorProof | null;
    if (!proof || proof.taskId !== taskId || proof.operationId !== operationId || proof.commandId !== op.commandId
      || proof.payloadHash !== op.receiptKey || proof.recipeHash !== op.recipeHash || proof.effectiveHash !== op.effectiveHash) return { kind: 'APPLIED_UNVERIFIED', reason: 'MISSING_OR_MISMATCHED_COMMIT_PROOF', planId: receipt.planId };
    try { return verifyOperatorSnapshot(proof, await this.owner.readVerificationSnapshot(actor.userId, receipt.planId)); }
    catch { return { kind: 'APPLIED_UNVERIFIED', reason: 'OWNER_READBACK_UNAVAILABLE', planId: receipt.planId }; }
  }
}
