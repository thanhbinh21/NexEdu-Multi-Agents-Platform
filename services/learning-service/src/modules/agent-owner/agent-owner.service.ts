import { randomUUID } from 'node:crypto';
import type {
  OwnerAdmission,
  OwnerAdmissionRequest,
  OwnerCommandAck,
  OwnerConfirmRequest,
  OwnerControlAck,
  OwnerDispatchResolution,
  OwnerDispatchResolutionRequest,
  OwnerExecuteV2Request,
  OwnerGrantAck,
  OwnerInvalidateRequest,
  OwnerPreparedProposal,
  OwnerPrepareRequest,
  OwnerReadbackResult,
  OwnerReceiptResult,
  OwnerResolveContextRequest,
  OwnerResolveContextResult,
  AgentOwnedRoadmapReadQueryV1,
  AgentRoadmapDetailQueryV1,
  OwnerTaskLocator,
  OwnerWriterPermit,
  OwnerWriterPermitAck,
  OwnerWriterPermitActivationRequest,
  OwnerWriterPermitRenewRequest,
  OwnerWriterPermitRevokeRequest,
  OwnerRecipe,
  OwnerComposedRoadmapRecipeV3,
  OwnerEditRecipeV1,
  OwnerRoadmapActionOperation,
  OwnerItemActionV2,
  OwnerStructureEditRecipeV3,
  OperatorReadbackOutcome,
  PersonalRoadmapCloneProposalView,
} from '@lms/types';
import { COMPANION_BOUNDS } from '@lms/types';
import {
  ownerAdmissionRequestSchema,
  ownerAdmissionSchema,
  ownerCommandAckSchema,
  ownerConfirmRequestSchema,
  ownerControlAckSchema,
  ownerDispatchResolutionRequestSchema,
  ownerDispatchResolutionSchema,
  ownerExecuteV2RequestSchema,
  ownerGrantAckSchema,
  ownerInvalidateRequestSchema,
  ownerRoadmapActionOperationSchema,
  ownerPreparedProposalSchema,
  ownerPrepareRequestSchema,
  ownerReadbackResultSchema,
  ownerReceiptResultSchema,
  ownerResolveContextRequestSchema,
  ownerResolveContextResultSchema,
  ownerTaskLocatorSchema,
  ownerWriterPermitAckSchema,
  ownerWriterPermitActivationRequestSchema,
  ownerWriterPermitRenewRequestSchema,
  ownerWriterPermitRevokeRequestSchema,
} from '@lms/types';
import { serviceBodyHash as hashSignedBody, type VerifiedUserIntent } from '@lms/nestjs-common';
import type { AiCapabilityProfile } from '@lms/nestjs-common';
import type { Prisma, AgentOwnerCommand, AgentOwnerTaskFence } from '../../generated/prisma/index.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { CompanionContextResolver } from './companion/companion-context.js';
import { operatorError, operatorJson, verifyOperatorSnapshot, type OperatorProof, type TaskActor } from './operator/operator-boundary.js';
import {
  personalCommandHash,
  personalFingerprint,
  type CommandAck,
  type PersonalCommandBoundary,
} from '../roadmap-knowledge/roadmap/personal-roadmap-command.js';
import type { OwnerArchivePreparation, PersonalRoadmapService, PreparedAgentEdit, PreparedSkillAppend } from '../roadmap-knowledge/roadmap/personal-roadmap.service.js';
import type { PreparedComposedCreate } from '../roadmap-knowledge/roadmap/personal-roadmap-structure.js';
import type { PreparedSkillsCreate, SkillsCreateRecipe } from '../roadmap-knowledge/roadmap/personal-roadmap-skills.js';

type ServiceActor = { traceId: string };
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/iu;
export type AgentOwnerPolicy = Pick<import('./operator/operator-boundary.js').TaskPolicy,
  'enabled' | 'allowApply' | 'version' | 'manifestVersion' | 'profileVersion' | 'taskTtlMs'>
  & {
    createGrant?: import('./policies/agent-owner.policy.js').AgentOwnerCreateGrant;
    developmentCreateGrant?: import('./policies/agent-owner.policy.js').LearningDevelopmentCreateGrant;
    productionOperations?: readonly string[];
  };
type OwnerJournalProof = OperatorProof & { payloadHash: string; ownerEpoch: number };
type PreparedOwnerEffect = PreparedSkillsCreate | PreparedComposedCreate | PreparedSkillAppend | OwnerArchivePreparation | PreparedAgentEdit;
const isCreateCommandKind = (kind: string): kind is 'SKILLS' | 'COMPOSED_ROADMAP' => kind === 'SKILLS' || kind === 'COMPOSED_ROADMAP';
type PreparedOwnerCommand = {
  recipe: OwnerRecipe;
  preview: OwnerPreparedProposal['preview'];
  projection: unknown;
  sourceFingerprint: string;
  recipeHash: string;
  effectiveHash: string;
  documentHash: string;
  initStateHash: string;
};
type ControlReceipt = { hash: string; result: OwnerControlAck; request?: OwnerInvalidateRequest };
const OWNER_WRITER_PERMIT_MAX_MS = 30_000;

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function transactionConflict(error: unknown): boolean {
  if (!record(error)) return false;
  const meta = record(error.meta) ? error.meta : {};
  return [error.code, meta.code].some((code) => ['P2002', 'P2034', '40001', '40P01'].includes(String(code ?? '').toUpperCase()));
}

function controlReceipts(value: unknown): Record<string, ControlReceipt> {
  if (!record(value)) return {};
  const source = record(value.receipts) ? value.receipts : value;
  return Object.fromEntries(Object.entries(source).filter((entry): entry is [string, ControlReceipt] => {
    const receipt = entry[1];
    return record(receipt) && typeof receipt.hash === 'string' && record(receipt.result);
  }));
}
function ownerEditOperations(value: unknown): OwnerRoadmapActionOperation[] {
  if (!record(value) || !Array.isArray(value.operations)) return [];
  return value.operations.filter((operation): operation is OwnerRoadmapActionOperation => ownerRoadmapActionOperationSchema.safeParse(operation).success);
}
function isOwnerEditMode(mode: string): mode is OwnerRoadmapActionOperation {
  return ownerRoadmapActionOperationSchema.options.includes(mode as OwnerRoadmapActionOperation);
}
function controlState(value: unknown, receipts = controlReceipts(value)) {
  const operations = ownerEditOperations(value);
  return { ...nativeAppendBinding(value), ...(operations.length ? { operations } : {}), receipts };
}

function nativeAppendBinding(value: unknown) {
  return record(value) && value.nativeOperation === 'APPEND' && typeof value.targetPlanId === 'string'
    ? { nativeOperation: 'APPEND' as const, targetPlanId: value.targetPlanId } : {};
}

function parseProof(value: unknown): OwnerJournalProof | null {
  if (!record(value) || typeof value.ownerId !== 'string' || typeof value.taskId !== 'string'
    || typeof value.operationId !== 'string' || typeof value.planId !== 'string'
    || !Number.isSafeInteger(value.planRevision) || !Number.isSafeInteger(value.progressRevision)
    || typeof value.title !== 'string' || typeof value.status !== 'string'
    || typeof value.documentHash !== 'string' || typeof value.initStateHash !== 'string'
    || typeof value.recipeHash !== 'string' || typeof value.effectiveHash !== 'string'
    || typeof value.commandId !== 'string' || typeof value.payloadHash !== 'string'
    || Object.prototype.hasOwnProperty.call(value, 'sourceRoadmapId') && value.sourceRoadmapId !== null && typeof value.sourceRoadmapId !== 'string'
    || !Number.isSafeInteger(value.ownerEpoch)) return null;
  return value as unknown as OwnerJournalProof;
}

export class AgentOwnerService {
  constructor(
    readonly prisma: PrismaService,
    readonly owner: PersonalRoadmapService,
    readonly policy: AgentOwnerPolicy,
    readonly assertActive: (actor: TaskActor) => Promise<TaskActor | void>,
    readonly companionContexts?: Pick<CompanionContextResolver, 'resolveCompanionContexts'>,
    readonly getOperatorProfile?: () => Promise<AiCapabilityProfile>,
  ) {}

  activateWriter(serviceActor: ServiceActor, raw: OwnerWriterPermitActivationRequest): Promise<OwnerWriterPermitAck> {
    return this.mutateWriterPermit('ACTIVATE', serviceActor, ownerWriterPermitActivationRequestSchema.parse(raw));
  }

  renewWriter(serviceActor: ServiceActor, raw: OwnerWriterPermitRenewRequest): Promise<OwnerWriterPermitAck> {
    return this.mutateWriterPermit('RENEW', serviceActor, ownerWriterPermitRenewRequestSchema.parse(raw));
  }

  revokeWriter(serviceActor: ServiceActor, raw: OwnerWriterPermitRevokeRequest): Promise<OwnerWriterPermitAck> {
    return this.mutateWriterPermit('REVOKE', serviceActor, ownerWriterPermitRevokeRequestSchema.parse(raw));
  }

  private async mutateWriterPermit(action: 'ACTIVATE' | 'RENEW' | 'REVOKE', serviceActor: ServiceActor,
    request: OwnerWriterPermitActivationRequest | OwnerWriterPermitRenewRequest | OwnerWriterPermitRevokeRequest): Promise<OwnerWriterPermitAck> {
    const requestHash = personalFingerprint({ action, request });
    const fence = await this.fence(request.taskId);
    await this.verifyOwner(this.ownerActor(fence, serviceActor));
    const update = async () => this.prisma.$transaction(async (tx) => {
      const current = await this.lockFence(tx, request.taskId);
      this.assertOwner(current, fence.ownerId);
      const prior = await tx.agentOwnerWriterPermitRequest.findUnique({
        where: { ownerId_requestId: { ownerId: current.ownerId, requestId: request.requestId } },
      });
      if (prior) {
        if (prior.taskId !== request.taskId || prior.action !== action || prior.requestHash !== requestHash) throw operatorError('REQUEST_MISMATCH');
        return this.writerPermitAck(prior, true);
      }

      if (action !== 'REVOKE') this.assertPolicyReady();

      const now = await this.databaseNow(tx);
      let status: 'ACTIVE' | 'REVOKED';
      let expiresAt: Date;
      if (action === 'ACTIVATE') {
        this.assertWritableFence(current, current.controlEpoch, now);
        if (current.currentOperationId === null) throw operatorError('STALE_TASK');
        const command = await tx.agentOwnerCommand.findFirst({ where: {
          taskId: current.taskId, ownerId: current.ownerId, operationId: current.currentOperationId,
        } });
        if (!command || command.state !== 'CONFIRMED' || !command.grantExpiresAt || command.grantExpiresAt <= now) throw operatorError('STALE_TASK');
        this.assertCreateGrant(command, now, current.ownerId);
        const newer = request.writerGeneration > current.writerGeneration
          || request.writerGeneration === current.writerGeneration && request.leaseToken > current.writerLeaseToken;
        if (!newer || current.writerPermitId === request.permitId) throw operatorError('STALE_TASK');
        if (!('leaseExpiresAt' in request)) throw operatorError('INVALID_INPUT', 400);
        expiresAt = this.writerPermitExpiry(request.leaseExpiresAt, now, current, command.grantExpiresAt);
        status = 'ACTIVE';
        await tx.agentOwnerTaskFence.update({ where: { taskId: current.taskId }, data: {
          writerGeneration: request.writerGeneration, writerLeaseToken: request.leaseToken,
          writerPermitId: request.permitId, writerPermitExpiresAt: expiresAt,
        } });
      } else if (action === 'RENEW') {
        this.assertWritableFence(current, current.controlEpoch, now);
        if (current.currentOperationId === null || !this.isCurrentWriter(current, request)
          || !current.writerPermitExpiresAt || current.writerPermitExpiresAt <= now) throw operatorError('STALE_TASK');
        const command = await tx.agentOwnerCommand.findFirst({ where: {
          taskId: current.taskId, ownerId: current.ownerId, operationId: current.currentOperationId,
        } });
        if (!command || command.state !== 'CONFIRMED' || !command.grantExpiresAt || command.grantExpiresAt <= now) throw operatorError('STALE_TASK');
        this.assertCreateGrant(command, now, current.ownerId);
        if (!('leaseExpiresAt' in request)) throw operatorError('INVALID_INPUT', 400);
        const requestedExpiry = this.writerPermitExpiry(request.leaseExpiresAt, now, current, command.grantExpiresAt);
        expiresAt = new Date(Math.max(current.writerPermitExpiresAt.getTime(), requestedExpiry.getTime()));
        status = 'ACTIVE';
        await tx.agentOwnerTaskFence.update({ where: { taskId: current.taskId }, data: { writerPermitExpiresAt: expiresAt } });
      } else {
        if (!this.isCurrentWriter(current, request) || !current.writerPermitExpiresAt) throw operatorError('STALE_TASK');
        expiresAt = now;
        status = 'REVOKED';
        await tx.agentOwnerTaskFence.update({ where: { taskId: current.taskId }, data: { writerPermitExpiresAt: now } });
      }

      const row = await tx.agentOwnerWriterPermitRequest.create({ data: {
        ownerId: current.ownerId, taskId: current.taskId, requestId: request.requestId, requestHash, action,
        writerGeneration: request.writerGeneration, leaseToken: request.leaseToken, permitId: request.permitId, status, expiresAt,
      } });
      return this.writerPermitAck(row, false);
    }, { isolationLevel: 'Serializable', maxWait: 10_000, timeout: 30_000 });
    try { return ownerWriterPermitAckSchema.parse(await update()); }
    catch (error) {
      if (!transactionConflict(error)) throw error;
      const prior = await this.prisma.agentOwnerWriterPermitRequest.findUnique({
        where: { ownerId_requestId: { ownerId: fence.ownerId, requestId: request.requestId } },
      });
      if (prior && prior.taskId === request.taskId && prior.action === action && prior.requestHash === requestHash) {
        return ownerWriterPermitAckSchema.parse(this.writerPermitAck(prior, true));
      }
      throw operatorError('STALE_TASK');
    }
  }

  private writerPermitExpiry(value: string, now: Date, fence: AgentOwnerTaskFence, grantExpiresAt: Date): Date {
    const requested = new Date(value);
    if (!Number.isFinite(requested.getTime()) || requested <= now) throw operatorError('EXPIRED');
    return new Date(Math.min(requested.getTime(), now.getTime() + OWNER_WRITER_PERMIT_MAX_MS,
      fence.expiresAt.getTime(), fence.consentExpiresAt?.getTime() ?? Number.MAX_SAFE_INTEGER, grantExpiresAt.getTime()));
  }

  private isCurrentWriter(current: AgentOwnerTaskFence, request: Pick<OwnerWriterPermit, 'writerGeneration' | 'leaseToken' | 'permitId'>): boolean {
    return current.writerGeneration === request.writerGeneration && current.writerLeaseToken === request.leaseToken
      && current.writerPermitId === request.permitId;
  }

  private writerPermitAck(row: { taskId: string; requestId: string; status: string; writerGeneration: number;
    leaseToken: number; permitId: string; expiresAt: Date }, replayed: boolean): OwnerWriterPermitAck {
    return ownerWriterPermitAckSchema.parse({ taskId: row.taskId, requestId: row.requestId, status: row.status,
      writerGeneration: row.writerGeneration, leaseToken: row.leaseToken, permitId: row.permitId,
      expiresAt: row.expiresAt.toISOString(), replayed });
  }

  private async databaseNow(tx: Prisma.TransactionClient): Promise<Date> {
    const rows = await tx.$queryRaw<Array<{ now: Date }>>`SELECT now() AS now`;
    if (!rows[0]?.now || !Number.isFinite(rows[0].now.getTime())) throw operatorError('UNAVAILABLE', 503);
    return rows[0].now;
  }

  async admit(intent: VerifiedUserIntent, raw: OwnerAdmissionRequest): Promise<OwnerAdmission> {
    const request = ownerAdmissionRequestSchema.parse(raw);
    const actor = this.intentActor(intent, request, 'agent-owner:admit', '/internal/agent-owner/tasks/admit');
    const canonicalActor = await this.verifyOwner(actor);
    const existing = await this.prisma.agentOwnerTaskFence.findUnique({ where: { ownerId_requestId: { ownerId: canonicalActor.userId, requestId: request.requestId } } });
    if (existing) return this.admissionReplay(existing, request);
    this.assertPolicyReady(false);
    if (request.kind === 'GOAL_TO_SKILLS' || request.kind === 'EDIT_OWNED_ROADMAP') {
      const profile = await this.currentOperatorProfile();
      this.assertCurrentProfile(profile);
      if (request.profileVersion !== profile.profileVersion || request.consent.profileVersion !== profile.profileVersion
        || request.consent.termsVersion !== profile.termsVersion) throw operatorError('CONSENT_STALE');
    }

    const now = new Date();
    const expiresAt = new Date(now.getTime() + this.policy.taskTtlMs);
    try {
      const fence = await this.prisma.agentOwnerTaskFence.create({ data: {
        taskId: request.taskId, ownerId: canonicalActor.userId, requestId: request.requestId, requestHash: request.requestHash,
        kind: request.kind, sourceTaskId: request.kind === 'ARCHIVE_CREATED_PLAN' ? request.sourceTaskId : null,
        status: 'ADMITTED', controls: request.kind === 'EDIT_OWNED_ROADMAP' ? { operations: request.operations, receipts: {} }
          : nativeAppendBinding(request), currentProposalRevision: 0, controlEpoch: 1,
        consentTermsVersion: request.kind !== 'ARCHIVE_CREATED_PLAN' ? request.consent.termsVersion : null,
        consentProfileVersion: request.kind !== 'ARCHIVE_CREATED_PLAN' ? request.consent.profileVersion : null,
        consentExpiresAt: request.kind !== 'ARCHIVE_CREATED_PLAN' ? expiresAt : null,
        profileVersion: request.kind !== 'ARCHIVE_CREATED_PLAN' ? request.profileVersion : this.policy.profileVersion,
        manifestVersion: this.policy.manifestVersion, policyVersion: this.policy.version, expiresAt,
      } });
      return this.admissionResult(fence, false);
    } catch (error) {
      if (!transactionConflict(error)) throw error;
      const winner = await this.prisma.agentOwnerTaskFence.findUnique({ where: { ownerId_requestId: { ownerId: canonicalActor.userId, requestId: request.requestId } } });
      if (winner) return this.admissionReplay(winner, request);
      throw operatorError('NOT_FOUND', 404);
    }
  }

  async prepare(serviceActor: ServiceActor, raw: OwnerPrepareRequest): Promise<OwnerPreparedProposal> {
    const request = ownerPrepareRequestSchema.parse(raw);
    const fence = await this.fence(request.taskId);
    const actor = this.ownerActor(fence, serviceActor);
    await this.verifyOwner(actor);
    const profile = fence.kind === 'GOAL_TO_SKILLS' || fence.kind === 'EDIT_OWNED_ROADMAP' ? await this.currentOperatorProfile() : undefined;
    this.assertWritableFence(fence, request.expectedControlEpoch);
    this.assertCurrentPolicy(fence, profile, false);
    this.assertConsent(fence, profile);
    const recipeKind = request.recipe.mode === 'ARCHIVE' ? 'ARCHIVE_CREATED_PLAN'
      : isOwnerEditMode(request.recipe.mode) ? 'EDIT_OWNED_ROADMAP' : 'GOAL_TO_SKILLS';
    if (fence.kind !== recipeKind || isOwnerEditMode(request.recipe.mode) && !ownerEditOperations(fence.controls).includes(request.recipe.mode)) {
      throw operatorError('OUTSIDE_SCOPE', 403);
    }
    const append = nativeAppendBinding(fence.controls);
    if (append.nativeOperation && (request.recipe.mode !== 'ADD_SKILL' || request.recipe.planId !== append.targetPlanId)
      || request.recipe.mode === 'ADD_SKILL' && !append.nativeOperation) {
      throw operatorError('OUTSIDE_SCOPE', 403);
    }
    const prepared = await this.prepareRecipe(actor.userId, request.recipe, fence.sourceTaskId);
    await this.verifyOwner(actor);
    const expiresAt = this.commandExpiry(fence);
    try {
      const proposal = await this.prisma.$transaction(async (tx) => {
        const current = await this.lockFence(tx, request.taskId);
        this.assertWritableFence(current, request.expectedControlEpoch);
        this.assertCurrentPolicy(current, profile, false);
        this.assertConsent(current, profile);
        if (current.ownerId !== actor.userId || current.status === 'UNCERTAIN') throw operatorError('UNKNOWN_OUTCOME');
        const prior = await tx.agentOwnerCommand.findFirst({ where: { taskId: request.taskId, proposalRevision: request.proposalRevision } });
        if (prior) {
          if (prior.operationId !== request.operationId || prior.commandId !== prepared.recipe.commandId
            || prior.recipeHash !== prepared.recipeHash || prior.effectiveHash !== prepared.effectiveHash) throw operatorError('REQUEST_MISMATCH');
          return this.proposalView(current, prior);
        }
        if (current.currentOperationId) throw operatorError('STALE_PROPOSAL');
        if (request.proposalRevision !== current.currentProposalRevision + 1) throw operatorError('STALE_PROPOSAL');
        const command = await tx.agentOwnerCommand.create({ data: {
          id: randomUUID(), taskId: request.taskId, ownerId: actor.userId, operationId: request.operationId,
          proposalRevision: request.proposalRevision, commandId: prepared.recipe.commandId, kind: prepared.recipe.mode,
          recipe: operatorJson(prepared.recipe), projection: operatorJson(prepared.projection),
          sourceFingerprint: prepared.sourceFingerprint, recipeHash: prepared.recipeHash, effectiveHash: prepared.effectiveHash,
          documentHash: prepared.documentHash, initStateHash: prepared.initStateHash,
        } });
        const nextFence = await tx.agentOwnerTaskFence.update({ where: { taskId: request.taskId }, data: {
          status: 'ACTIVE', currentProposalRevision: request.proposalRevision, currentOperationId: request.operationId,
        } });
        return this.proposalView(nextFence, command);
      }, { isolationLevel: 'Serializable', maxWait: 10_000, timeout: 30_000 });
      return ownerPreparedProposalSchema.parse(proposal);
    } catch (error) {
      if (!transactionConflict(error)) throw error;
      const winner = await this.prisma.agentOwnerCommand.findFirst({ where: { taskId: request.taskId, proposalRevision: request.proposalRevision } });
      const current = await this.prisma.agentOwnerTaskFence.findUnique({ where: { taskId: request.taskId } });
      if (winner && current && winner.operationId === request.operationId && winner.commandId === prepared.recipe.commandId
        && winner.recipeHash === prepared.recipeHash && winner.effectiveHash === prepared.effectiveHash) {
        return ownerPreparedProposalSchema.parse(this.proposalView(current, winner));
      }
      throw operatorError('REVISION_CONFLICT');
    }
  }

  async confirm(intent: VerifiedUserIntent, raw: OwnerConfirmRequest): Promise<OwnerGrantAck> {
    const request = ownerConfirmRequestSchema.parse(raw);
    const actor = this.intentActor(intent, request, 'agent-owner:confirm', `/internal/agent-owner/tasks/${request.taskId}/confirm`);
    const fence = await this.fence(request.taskId);
    this.assertOwner(fence, actor.userId);
    await this.verifyOwner(actor);
    const command = await this.command(fence, request.operationId);
    this.assertCreateGrant(command, new Date(), actor.userId);
    if (this.isNoOpEdit(command)) throw operatorError('NO_CHANGES', 409);
    const confirmationHash = personalFingerprint(request);
    if (command.state === 'CONFIRMED' || command.state === 'COMMITTED') {
      if (command.confirmationRequestId !== request.requestId || command.confirmationRequestHash !== confirmationHash) throw operatorError('REQUEST_MISMATCH');
      return this.grantResult(fence, command, true);
    }
    const profile = fence.kind === 'GOAL_TO_SKILLS' || fence.kind === 'EDIT_OWNED_ROADMAP' ? await this.currentOperatorProfile() : undefined;
    this.assertWritableFence(fence, request.controlEpoch);
    this.assertCurrentPolicy(fence, profile);
    this.assertConsent(fence, profile);
    await this.revalidate(command);
    await this.verifyOwner(actor);

    return this.runSerializable(() => this.prisma.$transaction(async (tx) => {
      const currentFence = await this.lockFence(tx, request.taskId);
      const currentCommand = await this.lockCommand(tx, currentFence.ownerId, command.commandId);
      const devGrant = this.policy.developmentCreateGrant;
      if (devGrant?.maxCreateEffects !== undefined || devGrant?.maxNativeEffects !== undefined) {
        const lockKey = `dev-create-grant:${devGrant.id}`;
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${lockKey}))`;
      }
      const now = this.policy.createGrant || devGrant ? await this.databaseNow(tx) : new Date();
      this.assertCreateGrant(currentCommand, now, actor.userId);
      this.assertOwner(currentFence, actor.userId);
      this.assertWritableFence(currentFence, request.controlEpoch);
      this.assertCurrentPolicy(currentFence, profile);
      this.assertConsent(currentFence, profile);
      if (currentFence.currentOperationId !== request.operationId) throw operatorError('STALE_PROPOSAL');
      this.assertCommandMatches(currentCommand, request);
      if (this.isNoOpEdit(currentCommand)) throw operatorError('NO_CHANGES', 409);
      if (currentCommand.state === 'CONFIRMED' || currentCommand.state === 'COMMITTED') {
        if (currentCommand.confirmationRequestId !== request.requestId || currentCommand.confirmationRequestHash !== confirmationHash) throw operatorError('REQUEST_MISMATCH');
        return this.grantResult(currentFence, currentCommand, true);
      }
      if (currentCommand.state !== 'PREPARED') throw operatorError('STALE_PROPOSAL');
      if (isCreateCommandKind(currentCommand.kind) && devGrant?.maxCreateEffects !== undefined) {
        const usedEffects = await tx.agentOwnerCommand.count({
          where: {
            kind: { in: ['SKILLS', 'COMPOSED_ROADMAP'] },
            grantAt: { gte: new Date(devGrant.startsAt) },
            id: { not: currentCommand.id },
            state: { in: ['CONFIRMED', 'APPLYING', 'COMMITTED', 'UNKNOWN'] },
          },
        });
        if (usedEffects >= devGrant.maxCreateEffects) throw operatorError('QUOTA_EXCEEDED', 429);
      }
      if (!isCreateCommandKind(currentCommand.kind) && devGrant?.maxNativeEffects !== undefined
        && devGrant.nativeTaskIds?.includes(currentCommand.taskId)
        && devGrant.nativeOperations?.includes((currentCommand.kind === 'ADD_SKILL' ? 'APPEND' : currentCommand.kind) as NonNullable<typeof devGrant.nativeOperations>[number])) {
        const { nativeOperations, nativeTaskIds, nativeTargetPlanIds } = devGrant;
        if (!nativeOperations || !nativeTaskIds || !nativeTargetPlanIds) throw operatorError('INTEGRITY_FAILURE', 500);
        const nativeCommandKinds = nativeOperations.map(operation => operation === 'APPEND' ? 'ADD_SKILL' : operation);
        const nativeTargets = nativeTaskIds.map((taskId, index) => ({
          taskId,
          recipe: { path: ['planId'], equals: nativeTargetPlanIds[index]! },
        }));
        const usedEffects = await tx.agentOwnerCommand.count({ where: {
          kind: { in: nativeCommandKinds },
          grantAt: { gte: new Date(devGrant.startsAt) },
          state: { in: ['CONFIRMED', 'APPLYING', 'COMMITTED', 'UNKNOWN'] },
          OR: nativeTargets,
        } });
        if (usedEffects >= devGrant.maxNativeEffects) throw operatorError('QUOTA_EXCEEDED', 429);
      }
      if (isCreateCommandKind(currentCommand.kind)) {
        const recipe = currentCommand.recipe as unknown as { title: string };
        await this.owner.assertUniqueActiveTitle(tx, currentFence.ownerId, recipe.title);
      }
      const expiresAt = new Date(Math.min(
        currentFence.expiresAt.getTime(),
        currentFence.consentExpiresAt?.getTime() ?? Number.MAX_SAFE_INTEGER,
        this.policy.createGrant ? Date.parse(this.policy.createGrant.expiresAt) : Number.MAX_SAFE_INTEGER,
        devGrant?.expiresAt ? Date.parse(devGrant.expiresAt) : Number.MAX_SAFE_INTEGER,
      ));
      if (expiresAt <= now) throw operatorError('EXPIRED');
      const updated = await tx.agentOwnerCommand.update({ where: { id: currentCommand.id }, data: {
        state: 'CONFIRMED', confirmationRequestId: request.requestId, confirmationRequestHash: confirmationHash,
        grantAt: now, grantExpiresAt: expiresAt, grantControlEpoch: currentFence.controlEpoch,
      } });
      return this.grantResult(currentFence, updated, false);
    }, { isolationLevel: 'Serializable', maxWait: 10_000, timeout: 30_000 })).then((result) => ownerGrantAckSchema.parse(result));
  }

  async execute(serviceActor: ServiceActor, raw: OwnerExecuteV2Request): Promise<OwnerCommandAck> {
    const request = ownerExecuteV2RequestSchema.parse(raw);
    const fence = await this.fence(request.taskId);
    const actor = this.ownerActor(fence, serviceActor);
    await this.verifyOwner(actor);
    const command = await this.command(fence, request.operationId);
    this.assertCreateGrant(command, new Date(), actor.userId);
    this.assertCommandMatches(command, request);
    if (this.isNoOpEdit(command)) throw operatorError('NO_CHANGES', 409);
    if (command.state === 'COMMITTED') {
      if (command.grantControlEpoch !== request.controlEpoch) throw operatorError('STALE_PROPOSAL');
      return this.committedAck(fence, command, true);
    }
    const profile = fence.kind === 'GOAL_TO_SKILLS' || fence.kind === 'EDIT_OWNED_ROADMAP' ? await this.currentOperatorProfile() : undefined;
    this.assertWritableFence(fence, request.controlEpoch);
    this.assertCurrentPolicy(fence, profile);
    this.assertConsent(fence, profile);
    if (command.state === 'UNKNOWN' || fence.status === 'UNCERTAIN') throw operatorError('UNKNOWN_OUTCOME');
    if (command.state !== 'CONFIRMED') throw operatorError('STALE_PROPOSAL');

    let resultProof: OwnerJournalProof | undefined;
    let resultReadback: OperatorReadbackOutcome | undefined;
    const afterReceipt = async (tx: Prisma.TransactionClient, ack: CommandAck, prepared: PreparedOwnerEffect) => {
      const proof = await this.persistOwnerProof(tx, fence, command, ack, prepared);
      resultProof = proof;
      resultReadback = this.readbackFromProof(proof, await this.snapshotInTransaction(tx, actor.userId, ack.planId));
    };
    const boundary = (operation: 'CREATE' | 'ADD_SKILL' | 'ARCHIVE' | 'EDIT_ROADMAP'): PersonalCommandBoundary<PreparedOwnerEffect> => ({
      beforeTransaction: async () => { await this.verifyOwner(actor); },
      authorize: async (tx, prepared) => {
        await this.verifyOwner(actor);
        const currentFence = await this.lockFence(tx, request.taskId);
        const now = await this.databaseNow(tx);
        const currentCommand = await this.lockCommand(tx, actor.userId, request.commandId);
        this.assertCreateGrant(currentCommand, now, actor.userId);
        this.assertOwner(currentFence, actor.userId);
        this.assertWritableFence(currentFence, request.controlEpoch, now);
        this.assertCurrentWriterPermit(currentFence, request.writerPermit, now);
        this.assertCurrentPolicy(currentFence, profile);
        this.assertConsent(currentFence, profile);
        if (currentFence.currentOperationId !== request.operationId) throw operatorError('STALE_PROPOSAL');
        this.assertCommandMatches(currentCommand, request);
        if (currentCommand.state !== 'CONFIRMED' || currentCommand.grantControlEpoch !== currentFence.controlEpoch
          || !currentCommand.grantAt || !currentCommand.grantExpiresAt || currentCommand.grantExpiresAt <= now) throw operatorError('STALE_PROPOSAL');
        if (operation === 'CREATE') {
          const created = prepared as PreparedSkillsCreate | PreparedComposedCreate;
          if (created.recipeHash !== currentCommand.recipeHash || created.effectiveHash !== currentCommand.effectiveHash
            || created.sourceFingerprint !== currentCommand.sourceFingerprint) throw operatorError('STALE_PROPOSAL');
        } else if (operation === 'ADD_SKILL') {
          const append = prepared as PreparedSkillAppend;
          if (append.recipeHash !== currentCommand.recipeHash || append.effectiveHash !== currentCommand.effectiveHash
            || append.sourceFingerprint !== currentCommand.sourceFingerprint) throw operatorError('STALE_PROPOSAL');
        } else if (operation === 'ARCHIVE') {
          const archive = prepared as OwnerArchivePreparation;
          const recipe = currentCommand.recipe as unknown as Extract<OwnerRecipe, { mode: 'ARCHIVE' }>;
          if (archive.planId !== recipe.planId || archive.revision !== recipe.expectedRevision || archive.status !== 'ACTIVE') throw operatorError('STALE_PROPOSAL');
          await tx.roadmapProgressState.upsert({ where: { userId: actor.userId }, create: { userId: actor.userId, revision: 0 }, update: {} });
          await tx.$queryRaw`SELECT user_id FROM roadmap_progress_states WHERE user_id = ${actor.userId} FOR UPDATE`;
          await tx.$queryRaw`SELECT id FROM personal_roadmaps WHERE id = ${recipe.planId} AND owner_id = ${actor.userId} FOR UPDATE`;
          const plan = await tx.personalRoadmap.findFirst({ where: { id: recipe.planId, ownerId: actor.userId } });
          const progress = await tx.roadmapProgressState.findUnique({ where: { userId: actor.userId } });
          const reviewedStateHash = personalFingerprint({ document: plan?.document, learningState: plan?.learningState, progressRevision: progress?.revision ?? 0 });
          const projection = currentCommand.projection as { reviewedStateHash?: unknown };
          if (!plan || plan.status !== 'ACTIVE' || plan.revision !== recipe.expectedRevision || projection.reviewedStateHash !== reviewedStateHash) throw operatorError('STALE_PROPOSAL');
        } else {
          const edit = prepared as PreparedAgentEdit;
          if (this.isNoOpEdit(currentCommand) || edit.recipeHash !== currentCommand.recipeHash
            || edit.effectiveHash !== currentCommand.effectiveHash || edit.sourceFingerprint !== currentCommand.sourceFingerprint
            || edit.recipe.commandId !== currentCommand.commandId || edit.recipe.mode !== currentCommand.kind) throw operatorError('STALE_PROPOSAL');
        }
        await tx.agentOwnerCommand.update({ where: { id: currentCommand.id }, data: { state: 'APPLYING' } });
      },
      afterReceipt,
    });

    const ack = command.kind === 'SKILLS'
      ? await this.owner.createSkillsWithBoundary(actor.userId, command.recipe as unknown as SkillsCreateRecipe,
        boundary('CREATE') as PersonalCommandBoundary<PreparedSkillsCreate>)
      : command.kind === 'COMPOSED_ROADMAP'
        ? await this.owner.createComposedWithBoundary(actor.userId, command.recipe as unknown as OwnerComposedRoadmapRecipeV3,
          boundary('CREATE') as PersonalCommandBoundary<PreparedComposedCreate>)
        : command.kind === 'ADD_SKILL'
          ? await this.owner.appendSkillWithBoundary(actor.userId, command.recipe as unknown as Extract<OwnerRecipe, { mode: 'ADD_SKILL' }>,
            boundary('ADD_SKILL') as PersonalCommandBoundary<PreparedSkillAppend>)
          : isOwnerEditMode(command.kind)
            ? await this.owner.applyAgentEditWithBoundary(actor.userId,
              await this.owner.prepareAgentEdit(actor.userId, command.recipe as unknown as OwnerEditRecipeV1 | OwnerItemActionV2 | OwnerStructureEditRecipeV3),
              boundary('EDIT_ROADMAP') as PersonalCommandBoundary<PreparedAgentEdit>)
            : await this.owner.archiveWithBoundary(actor.userId, (command.recipe as unknown as Extract<OwnerRecipe, { mode: 'ARCHIVE' }>).planId,
              this.archiveInput(command.recipe as unknown as Extract<OwnerRecipe, { mode: 'ARCHIVE' }>), boundary('ARCHIVE') as PersonalCommandBoundary<OwnerArchivePreparation>);
    const currentFence = await this.fence(request.taskId);
    const currentCommand = await this.command(currentFence, request.operationId);
    if (currentCommand.state !== 'COMMITTED') {
      if (ack.replayed) throw operatorError('INTEGRITY_FAILURE', 500);
      throw operatorError('UNKNOWN_OUTCOME');
    }
    const proof = resultProof ?? parseProof(currentCommand.commitProof);
    const readback = resultReadback ?? (record(currentCommand.readback) ? currentCommand.readback as unknown as OperatorReadbackOutcome : undefined);
    if (!proof) throw operatorError('INTEGRITY_FAILURE', 500);
    return this.commandAck(currentFence, currentCommand, { ...ack, replayed: ack.replayed }, proof, readback);
  }

  async resolveDispatch(serviceActor: ServiceActor, raw: OwnerDispatchResolutionRequest): Promise<OwnerDispatchResolution> {
    const request = ownerDispatchResolutionRequestSchema.parse(raw);
    const unresolved = () => ownerDispatchResolutionSchema.parse({ kind: 'UNRESOLVED', taskId: request.taskId, commandId: request.commandId });
    const fence = await this.prisma.agentOwnerTaskFence.findUnique({ where: { taskId: request.taskId } });
    if (!fence) return unresolved();
    const actor = this.ownerActor(fence, serviceActor);
    await this.verifyOwner(actor);
    const command = await this.prisma.agentOwnerCommand.findFirst({ where: {
      taskId: request.taskId, ownerId: actor.userId, commandId: request.commandId,
    } });
    if (!command) return unresolved();
    this.assertCommandMatches(command, request);
    if (command.state === 'COMMITTED') return this.committedDispatchResolution(serviceActor, request, actor);
    if (command.state !== 'CONFIRMED' || fence.currentOperationId !== command.operationId) return unresolved();

    let profile: AiCapabilityProfile | undefined;
    if (!command.grantAt || !command.grantExpiresAt) return unresolved();
    const expiredGrant = command.grantExpiresAt <= new Date();
    if (!expiredGrant) {
      try {
        profile = fence.kind === 'GOAL_TO_SKILLS' || fence.kind === 'EDIT_OWNED_ROADMAP' ? await this.currentOperatorProfile() : undefined;
        this.assertWritableFence(fence, request.controlEpoch);
        this.assertCurrentPolicy(fence, profile);
        this.assertConsent(fence, profile);
        if (command.grantControlEpoch !== fence.controlEpoch) return unresolved();
        await this.revalidate(command);
      } catch {
        return unresolved();
      }
    }
    await this.verifyOwner(actor);

    const result = await this.prisma.$transaction(async (tx) => {
      const currentFence = await this.lockFence(tx, request.taskId);
      const currentCommand = await this.lockCommand(tx, actor.userId, request.commandId);
      this.assertOwner(currentFence, actor.userId);
      this.assertCommandMatches(currentCommand, request);
      if (currentCommand.state === 'COMMITTED') return { kind: 'COMMITTED' as const };
      if (currentCommand.state !== 'CONFIRMED' || currentFence.currentOperationId !== currentCommand.operationId) return unresolved();

      const now = await this.databaseNow(tx);
      if (!currentCommand.grantAt || !currentCommand.grantExpiresAt || currentCommand.grantControlEpoch !== currentFence.controlEpoch
        || currentCommand.nativeReceiptRef || currentCommand.commitProof) return unresolved();
      const expected = request.writerPermit;
      if (expiredGrant) {
        if (currentCommand.grantExpiresAt > now || currentFence.controlEpoch !== request.controlEpoch
          || !this.isCurrentWriter(currentFence, expected) || !currentFence.writerPermitExpiresAt
          || currentFence.writerPermitExpiresAt > now) return unresolved();
        const revocation = await tx.agentOwnerWriterPermitRequest.findFirst({ where: {
          taskId: request.taskId, ownerId: actor.userId, action: 'REVOKE', status: 'REVOKED',
          writerGeneration: expected.writerGeneration, leaseToken: expected.leaseToken, permitId: expected.permitId,
        } });
        if (!revocation) return unresolved();
      } else {
        try {
          this.assertWritableFence(currentFence, request.controlEpoch, now);
          this.assertCurrentPolicy(currentFence, profile);
          this.assertConsent(currentFence, profile, now);
        } catch {
          return unresolved();
        }
        if (currentCommand.grantExpiresAt <= now) return unresolved();
      }

      // Match execute's fence → command → native-receipt order. Serializable isolation protects absence from a concurrent insert.
      await tx.$queryRaw`SELECT command_id FROM personal_roadmap_commands WHERE owner_id = ${actor.userId} AND command_id = ${request.commandId} FOR UPDATE`;
      const nativeReceipt = await tx.personalRoadmapCommand.findUnique({
        where: { ownerId_commandId: { ownerId: actor.userId, commandId: request.commandId } },
      });
      if (nativeReceipt) return unresolved();

      const fenceIsAtLeastExpected = currentFence.writerGeneration > expected.writerGeneration
        || currentFence.writerGeneration === expected.writerGeneration && currentFence.writerLeaseToken >= expected.leaseToken;
      const fencedThrough = fenceIsAtLeastExpected
        ? { writerGeneration: currentFence.writerGeneration, leaseToken: currentFence.writerLeaseToken }
        : { writerGeneration: expected.writerGeneration, leaseToken: expected.leaseToken };
      if (!expiredGrant && !fenceIsAtLeastExpected) {
        await tx.agentOwnerTaskFence.update({ where: { taskId: request.taskId }, data: {
          writerGeneration: expected.writerGeneration, writerLeaseToken: expected.leaseToken,
          writerPermitId: expected.permitId, writerPermitExpiresAt: now,
        } });
      } else if (!expiredGrant && currentFence.writerGeneration === expected.writerGeneration
        && currentFence.writerLeaseToken === expected.leaseToken && currentFence.writerPermitId === expected.permitId) {
        await tx.agentOwnerTaskFence.update({ where: { taskId: request.taskId }, data: { writerPermitExpiresAt: now } });
      }
      return ownerDispatchResolutionSchema.parse({ kind: 'NO_EFFECT_FENCED', taskId: request.taskId, commandId: request.commandId,
        expectedWriterPermit: expected, fencedThrough });
    }, { isolationLevel: 'Serializable', maxWait: 10_000, timeout: 30_000 });

    return result.kind === 'COMMITTED'
      ? this.committedDispatchResolution(serviceActor, request, actor)
      : ownerDispatchResolutionSchema.parse(result);
  }

  private async committedDispatchResolution(serviceActor: ServiceActor, request: OwnerDispatchResolutionRequest, actor: TaskActor): Promise<OwnerDispatchResolution> {
    const unresolved = () => ownerDispatchResolutionSchema.parse({ kind: 'UNRESOLVED', taskId: request.taskId, commandId: request.commandId });
    let receipt: OwnerReceiptResult;
    try { receipt = await this.receipt(serviceActor, { taskId: request.taskId, commandId: request.commandId }); }
    catch { await this.verifyOwner(actor); return unresolved(); }
    if (receipt.status !== 'COMMITTED') return unresolved();

    let readback: OperatorReadbackOutcome;
    try { readback = await this.readback(serviceActor, { taskId: request.taskId, commandId: request.commandId }); }
    catch {
      await this.verifyOwner(actor);
      readback = { kind: 'UNKNOWN', reason: 'READBACK_UNAVAILABLE' };
    }
    return ownerDispatchResolutionSchema.parse({ kind: 'COMMITTED', commandId: request.commandId, evidence: { receipt, readback } });
  }

  async receipt(serviceActor: ServiceActor, raw: OwnerTaskLocator): Promise<OwnerReceiptResult> {
    const locator = ownerTaskLocatorSchema.parse(raw);
    const fence = await this.fence(locator.taskId);
    const actor = this.ownerActor(fence, serviceActor);
    await this.verifyOwner(actor);
    let command = await this.prisma.agentOwnerCommand.findFirst({ where: { taskId: locator.taskId, ownerId: fence.ownerId, commandId: locator.commandId } });
    if (!command) return ownerReceiptResultSchema.parse({ status: 'NOT_FOUND', commandId: locator.commandId });
    if (command.state === 'PREPARED') {
      command = await this.runSerializable(() => this.prisma.$transaction(async (tx) => {
        const currentFence = await this.lockFence(tx, locator.taskId);
        this.assertOwner(currentFence, fence.ownerId);
        const currentCommand = await this.lockCommand(tx, fence.ownerId, locator.commandId);
        if (currentCommand.taskId !== locator.taskId) throw operatorError('INTEGRITY_FAILURE', 500);
        if (currentCommand.state !== 'PREPARED') return currentCommand;

        const now = await this.databaseNow(tx);
        if (this.commandExpiry(currentFence) > now || currentCommand.nativeReceiptRef || currentCommand.commitProof) return currentCommand;

        await tx.$queryRaw`SELECT command_id FROM personal_roadmap_commands WHERE owner_id = ${fence.ownerId} AND command_id = ${locator.commandId} FOR UPDATE`;
        const nativeReceipt = await tx.personalRoadmapCommand.findUnique({
          where: { ownerId_commandId: { ownerId: fence.ownerId, commandId: locator.commandId } },
        });
        if (nativeReceipt) return currentCommand;
        return tx.agentOwnerCommand.update({ where: { id: currentCommand.id }, data: { state: 'EXPIRED' } });
      }, { isolationLevel: 'Serializable', maxWait: 10_000, timeout: 30_000 }));
    }
    if (command.state !== 'COMMITTED') return ownerReceiptResultSchema.parse({
      status: command.state === 'REVOKED' || command.state === 'EXPIRED' ? 'REVOKED' : command.state === 'UNKNOWN' ? 'UNKNOWN' : 'PENDING', commandId: locator.commandId,
    });
    const ack = await this.committedAck(fence, command, true);
    const proof = parseProof(command.commitProof);
    if (!proof) throw operatorError('INTEGRITY_FAILURE', 500);
    return ownerReceiptResultSchema.parse({ status: 'COMMITTED', commandId: command.commandId,
      ownerEpoch: proof.ownerEpoch, proofLocator: this.proofLocator(proof), ack });
  }

  async readback(serviceActor: ServiceActor, raw: OwnerTaskLocator): Promise<OwnerReadbackResult> {
    const locator = ownerTaskLocatorSchema.parse(raw);
    const fence = await this.fence(locator.taskId);
    const actor = this.ownerActor(fence, serviceActor);
    await this.verifyOwner(actor);
    const command = await this.prisma.agentOwnerCommand.findFirst({ where: { taskId: locator.taskId, ownerId: fence.ownerId, commandId: locator.commandId } });
    if (!command || command.state !== 'COMMITTED') return ownerReadbackResultSchema.parse({ kind: 'UNKNOWN', reason: 'NO_OWNER_RECEIPT' });
    const proof = parseProof(command.commitProof);
    if (!proof) return ownerReadbackResultSchema.parse({ kind: 'INTEGRITY_FAILURE', reason: 'PROOF_INVALID' });
    const receipt = await this.owner.lookupPersonalReceipt(actor.userId, command.commandId, proof.payloadHash);
    if (!receipt) return ownerReadbackResultSchema.parse({ kind: 'INTEGRITY_FAILURE', reason: 'PROOF_WITHOUT_RECEIPT' });
    const current = await this.owner.readVerificationSnapshot(actor.userId, proof.planId);
    const outcome = verifyOperatorSnapshot(proof, current);
    await this.prisma.agentOwnerCommand.update({ where: { id: command.id }, data: { readback: operatorJson(outcome) } });
    return ownerReadbackResultSchema.parse(outcome);
  }

  async findCancellationReceipt(actor: TaskActor, taskId: string, requestId: string) {
    const fence = await this.fence(taskId);
    this.assertOwner(fence, actor.userId);
    await this.verifyOwner(actor);
    const prior = controlReceipts(fence.controls)[requestId];
    if (!prior?.request) return null;
    const invalidation = ownerInvalidateRequestSchema.parse(prior.request);
    const ownerAck = ownerControlAckSchema.parse({ ...prior.result, replayed: true });
    if (invalidation.taskId !== taskId || invalidation.requestId !== requestId || invalidation.action !== 'CANCEL'
      || ownerAck.taskId !== taskId || ownerAck.requestId !== requestId || ownerAck.action !== 'CANCEL'
      || ownerAck.expectedTaskRevision !== invalidation.expectedTaskRevision
      || ownerAck.controlEpoch !== invalidation.controlEpoch + (ownerAck.status === 'COMMITTED' ? 0 : 1)
      || personalFingerprint(invalidation) !== prior.hash) throw operatorError('INTEGRITY_FAILURE');
    return { invalidation, ownerAck };
  }

  async invalidate(intent: VerifiedUserIntent, raw: OwnerInvalidateRequest): Promise<OwnerControlAck> {
    const request = ownerInvalidateRequestSchema.parse(raw);
    const actor = this.intentActor(intent, request, 'agent-owner:invalidate', `/internal/agent-owner/tasks/${request.taskId}/invalidate`);
    const fence = await this.fence(request.taskId);
    this.assertOwner(fence, actor.userId);
    await this.verifyOwner(actor);
    const hash = personalFingerprint(request);
    const prior = controlReceipts(fence.controls)[request.requestId];
    if (prior) {
      if (prior.hash !== hash) throw operatorError('REQUEST_MISMATCH');
      return ownerControlAckSchema.parse({ ...prior.result, replayed: true });
    }
    const profile = request.action !== 'CANCEL' && (fence.kind === 'GOAL_TO_SKILLS' || fence.kind === 'EDIT_OWNED_ROADMAP')
      ? await this.currentOperatorProfile() : undefined;
    if (request.action !== 'CANCEL') {
      this.assertCurrentPolicy(fence, profile, false);
      this.assertConsent(fence, profile);
    }
    const result = await this.runSerializable(() => this.prisma.$transaction(async (tx) => {
      const current = await this.lockFence(tx, request.taskId);
      this.assertOwner(current, actor.userId);
      const controls = controlReceipts(current.controls);
      const prior = controls[request.requestId];
      if (prior) {
        if (prior.hash !== hash) throw operatorError('REQUEST_MISMATCH');
        return ownerControlAckSchema.parse({ ...prior.result, replayed: true });
      }
      if (request.controlEpoch !== current.controlEpoch) throw operatorError('STALE_TASK');
      if (request.action !== 'CANCEL') {
        this.assertCurrentPolicy(current, profile, false);
        this.assertConsent(current, profile);
      }
      if (Object.keys(controls).length >= 32) throw operatorError('QUOTA_EXCEEDED', 429);
      const currentCommand = current.currentOperationId
        ? await this.lockOperation(tx, current.taskId, current.ownerId, current.currentOperationId)
        : null;
      if (currentCommand?.state === 'COMMITTED') {
        const result = ownerControlAckSchema.parse({ taskId: request.taskId, requestId: request.requestId, action: request.action,
          status: 'COMMITTED', expectedTaskRevision: request.expectedTaskRevision, controlEpoch: current.controlEpoch, replayed: false });
        controls[request.requestId] = { hash, result, request };
        await tx.agentOwnerTaskFence.update({ where: { taskId: request.taskId }, data: { controls: operatorJson(controlState(current.controls, controls)) } });
        return result;
      }
      if (request.operationId && (current.currentOperationId !== request.operationId
        || current.currentProposalRevision !== request.proposalRevision)) throw operatorError('STALE_PROPOSAL');
      if (currentCommand?.state === 'CONFIRMED' && request.action !== 'CANCEL') throw operatorError('STALE_PROPOSAL');
      const nextEpoch = current.controlEpoch + 1;
      const uncertain = currentCommand?.state === 'UNKNOWN' || currentCommand?.state === 'APPLYING';
      if (currentCommand && !uncertain && ['PREPARED', 'CONFIRMED'].includes(currentCommand.state)) {
        await tx.agentOwnerCommand.update({ where: { id: currentCommand.id }, data: { state: 'REVOKED' } });
      }
      const status = uncertain ? 'UNCERTAIN' : request.action === 'CANCEL' ? 'CANCELLED' : 'ACTIVE';
      const responseStatus = uncertain || request.action !== 'CANCEL' ? 'INVALIDATED' : 'CANCELLED';
      const result = ownerControlAckSchema.parse({ taskId: request.taskId, requestId: request.requestId, action: request.action,
        status: responseStatus, expectedTaskRevision: request.expectedTaskRevision, controlEpoch: nextEpoch, replayed: false });
      controls[request.requestId] = { hash, result, request };
      await tx.agentOwnerTaskFence.update({ where: { taskId: request.taskId }, data: { status, controlEpoch: nextEpoch,
        currentOperationId: currentCommand ? null : current.currentOperationId, controls: operatorJson(controlState(current.controls, controls)) } });
      return result;
    }, { isolationLevel: 'Serializable', maxWait: 10_000, timeout: 30_000 }));
    return ownerControlAckSchema.parse(result);
  }

  private async runSerializable<T>(work: () => Promise<T>): Promise<T> {
    for (let attempt = 0; attempt < 3; attempt += 1) {
      try {
        return await work();
      } catch (error) {
        if (!transactionConflict(error) || attempt === 2) throw error;
      }
    }
    throw operatorError('REVISION_CONFLICT');
  }

  async resolveContext(serviceActor: ServiceActor, raw: OwnerResolveContextRequest): Promise<OwnerResolveContextResult> {
    const request = ownerResolveContextRequestSchema.parse(raw);
    const actor = await this.verifyOwner({ userId: request.actorId, userRole: 'learner', traceId: serviceActor.traceId });
    if (!this.companionContexts) throw operatorError('UNAVAILABLE', 503);
    const resolution = await this.companionContexts.resolveCompanionContexts(actor, request.refs, AbortSignal.timeout(COMPANION_BOUNDS.retrievalTimeoutMs),
      request.includeLearningEvidence ? { includeLearningEvidence: true } : undefined);
    if (resolution.rejected.length || resolution.contexts.length !== request.refs.length) throw operatorError('CONTEXT_UNAVAILABLE');
    return ownerResolveContextResultSchema.parse({ contexts: resolution.contexts });
  }

  async queryUserRoadmaps(actor: TaskActor, query?: AgentOwnedRoadmapReadQueryV1) {
    const canonicalActor = await this.verifyOwner(actor);
    return query ? this.owner.listAgentRoadmapSummaries(canonicalActor.userId, query) : this.owner.listAgentRoadmapSummaries(canonicalActor.userId);
  }

  async findCloneProposalForTurn(actor: TaskActor, originatingTurnId: string): Promise<PersonalRoadmapCloneProposalView | null> {
    const canonicalActor = await this.verifyOwner(actor);
    return this.owner.findCloneProposalForTurn(canonicalActor.userId, originatingTurnId);
  }

  async cancelCloneProposalForTurn(actor: TaskActor, originatingTurnId: string, requestId: string) {
    if (!actor.userId || !UUID_PATTERN.test(originatingTurnId) || !UUID_PATTERN.test(requestId)) throw operatorError('INVALID_INPUT', 400);
    const canonicalActor = await this.verifyOwner(actor);
    const result = await this.owner.cancelCloneProposalForTurn(canonicalActor.userId, originatingTurnId, { requestId });
    return { status: result.status, ...('proposalId' in result && result.proposalId ? { proposalId: result.proposalId } : {}) };
  }

  async getRoadmapDetail(actor: TaskActor, roadmapId: string, query?: AgentRoadmapDetailQueryV1) {
    const canonicalActor = await this.verifyOwner(actor);
    return query ? this.owner.getAgentRoadmapDetail(canonicalActor.userId, roadmapId, query) : this.owner.getAgentRoadmapDetail(canonicalActor.userId, roadmapId);
  }

  private async prepareRecipe(ownerId: string, recipe: OwnerRecipe, sourceTaskId: string | null): Promise<PreparedOwnerCommand> {
    if (recipe.mode === 'SKILLS') {
      if (recipe.skills.length > 3 || recipe.skills.some((skill) => skill.catalogRef?.kind !== 'ROADMAP')) throw operatorError('OUTSIDE_SCOPE', 403);
      const draft = await this.owner.prepareSkillsCreate(ownerId, { commandId: recipe.commandId, title: recipe.title, skills: recipe.skills,
        ...(recipe.excludedCanonicalItemIds?.length ? { excludedCanonicalItemIds: recipe.excludedCanonicalItemIds } : {}) });
      if (draft.gaps.length) throw operatorError('OUTSIDE_SCOPE', 403);
      if (draft.recipe.sourceFingerprint !== recipe.sourceFingerprint) throw operatorError('STALE_PROPOSAL');
      return { recipe: draft.recipe, preview: { kind: 'SKILLS', title: draft.projection.title, document: draft.projection.document,
        publicSources: draft.publicSources, impacts: draft.impacts, gaps: draft.gaps,
        ...(draft.pruning ? { itemPruning: draft.pruning } : {}) }, projection: {
        nativeProjection: draft.projection, publicSources: draft.publicSources, impacts: draft.impacts, gaps: draft.gaps,
        ...(draft.pruning ? { itemPruning: draft.pruning } : {}),
      },
        sourceFingerprint: draft.sourceFingerprint, recipeHash: draft.recipeHash, effectiveHash: draft.effectiveHash,
        documentHash: draft.documentHash, initStateHash: draft.initStateHash };
    }
    if (recipe.mode === 'COMPOSED_ROADMAP') {
      const draft = await this.owner.prepareComposedCreate(ownerId, recipe);
      if (draft.sourceFingerprint !== recipe.sourceFingerprint) throw operatorError('STALE_PROPOSAL');
      return { recipe: draft.recipe, preview: draft.preview, projection: draft,
        sourceFingerprint: draft.sourceFingerprint, recipeHash: draft.recipeHash, effectiveHash: draft.effectiveHash,
        documentHash: draft.documentHash, initStateHash: draft.initStateHash };
    }
    if (recipe.mode === 'ADD_SKILL') {
      const draft = await this.owner.prepareSkillAppend(ownerId, recipe);
      return { recipe: draft.recipe, preview: draft.preview, projection: draft,
        sourceFingerprint: draft.sourceFingerprint, recipeHash: draft.recipeHash, effectiveHash: draft.effectiveHash,
        documentHash: draft.documentHash, initStateHash: draft.initStateHash };
    }
    if (isOwnerEditMode(recipe.mode)) {
      const draft = await this.owner.prepareAgentEdit(ownerId, recipe as OwnerEditRecipeV1 | OwnerItemActionV2 | OwnerStructureEditRecipeV3);
      return { recipe: draft.recipe, preview: draft.preview, projection: draft,
        sourceFingerprint: draft.sourceFingerprint, recipeHash: draft.recipeHash, effectiveHash: draft.effectiveHash,
        documentHash: draft.documentHash, initStateHash: draft.initStateHash };
    }
    const sourceTask = sourceTaskId ? await this.prisma.agentOwnerCommand.findFirst({ where: { ownerId, taskId: sourceTaskId,
      kind: { in: ['SKILLS', 'COMPOSED_ROADMAP'] }, state: 'COMMITTED', commitProof: { path: ['planId'], equals: recipe.planId } } }) : null;
    const sourceProof = parseProof(sourceTask?.commitProof);
    if (!sourceProof || sourceProof.planId !== recipe.planId) throw operatorError('OUTSIDE_SCOPE', 403);
    const snapshot = await this.owner.readVerificationSnapshot(ownerId, recipe.planId);
    if (snapshot.status !== 'ACTIVE' || snapshot.planRevision !== recipe.expectedRevision) throw operatorError('STALE_PROPOSAL');
    const reviewedStateHash = personalFingerprint({ document: snapshot.document, learningState: snapshot.learningState, progressRevision: snapshot.progressRevision });
    const sourceFingerprint = personalFingerprint({ planId: snapshot.planId, title: snapshot.title, status: snapshot.status,
      revision: snapshot.planRevision, reviewedStateHash });
    const projection = { planId: snapshot.planId, title: snapshot.title, revision: snapshot.planRevision, status: snapshot.status,
      reviewedStateHash, sourceTaskId: sourceProof.taskId };
    const original = sourceProof;
    const changesSinceCreate = {
      documentChanged: personalFingerprint(snapshot.document) !== original.documentHash,
      localStateChanged: personalFingerprint(snapshot.learningState) !== original.initStateHash,
      learningProgressChanged: snapshot.progressRevision > original.progressRevision,
      titleChanged: snapshot.title !== original.title,
    };
    const recipeHash = personalFingerprint(recipe);
    const effectiveHash = personalFingerprint({ sourceFingerprint, projection });
    return { recipe, preview: { kind: 'ARCHIVE', planId: recipe.planId, title: snapshot.title, status: snapshot.status,
      revision: snapshot.planRevision, changesSinceCreate }, projection: { ...projection, changesSinceCreate }, sourceFingerprint, recipeHash, effectiveHash,
      documentHash: personalFingerprint(snapshot.document), initStateHash: personalFingerprint(snapshot.learningState) };
  }

  private proposalView(fence: AgentOwnerTaskFence, command: AgentOwnerCommand): OwnerPreparedProposal {
    const preview = command.kind === 'SKILLS' ? this.skillsPreview(command)
      : command.kind === 'COMPOSED_ROADMAP' ? this.editPreview(command)
        : command.kind === 'ADD_SKILL' ? this.appendSkillPreview(command)
          : isOwnerEditMode(command.kind) ? this.editPreview(command) : this.archivePreview(command);
    return { taskId: command.taskId, operationId: command.operationId, proposalRevision: command.proposalRevision,
      controlEpoch: fence.controlEpoch, commandId: command.commandId, sourceFingerprint: command.sourceFingerprint,
      recipeHash: command.recipeHash, effectiveHash: command.effectiveHash, documentHash: command.documentHash,
      initStateHash: command.initStateHash, expiresAt: this.commandExpiry(fence).toISOString(), preview };
  }

  private skillsPreview(command: AgentOwnerCommand): OwnerPreparedProposal['preview'] {
    const stored = command.projection as unknown as { nativeProjection: PreparedSkillsCreate['projection'];
      publicSources: PreparedSkillsCreate['publicSources']; impacts: PreparedSkillsCreate['impacts']; gaps: PreparedSkillsCreate['gaps'];
      itemPruning?: PreparedSkillsCreate['pruning'] };
    return { kind: 'SKILLS', title: stored.nativeProjection.title, document: stored.nativeProjection.document,
      publicSources: stored.publicSources, impacts: stored.impacts, gaps: stored.gaps,
      ...(stored.itemPruning ? { itemPruning: stored.itemPruning } : {}) };
  }

  private archivePreview(command: AgentOwnerCommand): OwnerPreparedProposal['preview'] {
    const stored = command.projection as { planId: string; title: string; status: 'ACTIVE' | 'ARCHIVED'; revision: number;
      changesSinceCreate: { documentChanged: boolean; localStateChanged: boolean; learningProgressChanged: boolean; titleChanged: boolean } };
    return { kind: 'ARCHIVE', planId: stored.planId, title: stored.title, status: stored.status, revision: stored.revision,
      changesSinceCreate: stored.changesSinceCreate };
  }

  private appendSkillPreview(command: AgentOwnerCommand): OwnerPreparedProposal['preview'] {
    const stored = command.projection as unknown as PreparedSkillAppend;
    return stored.preview;
  }

  private editPreview(command: AgentOwnerCommand): OwnerPreparedProposal['preview'] {
    const stored = command.projection as { preview?: unknown };
    return ownerPreparedProposalSchema.shape.preview.parse(stored.preview);
  }

  private isNoOpEdit(command: AgentOwnerCommand): boolean {
    if (!isOwnerEditMode(command.kind) || !record(command.projection) || !record(command.projection.preview)) return false;
    if (command.kind === 'EDIT_COMPOSED_STRUCTURE') {
      const preview = command.projection.preview as { sourceDocumentHash?: unknown; resultingDocumentHash?: unknown };
      return typeof preview.sourceDocumentHash === 'string' && preview.sourceDocumentHash === preview.resultingDocumentHash;
    }
    if (!record(command.projection.preview.operation)) return false;
    return command.projection.preview.operation.noOp === true;
  }

  private async revalidate(command: AgentOwnerCommand): Promise<void> {
    const fence = await this.fence(command.taskId);
    const prepared = await this.prepareRecipe(command.ownerId, command.recipe as unknown as OwnerRecipe, fence.sourceTaskId);
    if (prepared.recipeHash !== command.recipeHash || prepared.effectiveHash !== command.effectiveHash
      || prepared.sourceFingerprint !== command.sourceFingerprint) throw operatorError('STALE_PROPOSAL');
  }

  private async persistOwnerProof(tx: Prisma.TransactionClient, fence: AgentOwnerTaskFence, command: AgentOwnerCommand,
    ack: CommandAck, prepared: PreparedOwnerEffect): Promise<OwnerJournalProof> {
    const plan = await tx.personalRoadmap.findFirst({ where: { id: ack.planId, ownerId: fence.ownerId } });
    if (!plan) throw operatorError('INTEGRITY_FAILURE', 500);
    const progress = await tx.roadmapProgressState.findUnique({ where: { userId: fence.ownerId } });
    const payloadHash = this.nativePayloadHash(fence.ownerId, command);
    const proof: OwnerJournalProof = { ownerId: fence.ownerId, taskId: fence.taskId, operationId: command.operationId, planId: plan.id,
      planRevision: ack.revision, progressRevision: progress?.revision ?? 0, title: plan.title, status: plan.status,
      sourceRoadmapId: plan.sourceRoadmapId,
      documentHash: personalFingerprint(plan.document), initStateHash: personalFingerprint(plan.learningState),
      recipeHash: command.recipeHash, effectiveHash: command.effectiveHash, commandId: command.commandId, payloadHash,
      ownerEpoch: command.grantControlEpoch ?? fence.controlEpoch };
    if (prepared && 'projection' in prepared) {
      if (personalFingerprint({ sourceFingerprint: prepared.sourceFingerprint, projection: {
        title: plan.title, status: plan.status, revision: plan.revision, sourceRoadmapId: plan.sourceRoadmapId,
        document: plan.document, learningState: plan.learningState,
      } }) !== prepared.effectiveHash) throw operatorError('INTEGRITY_FAILURE', 500);
    }
    const snapshot = { ownerId: fence.ownerId, planId: plan.id, title: plan.title, status: plan.status, planRevision: plan.revision,
      sourceRoadmapId: plan.sourceRoadmapId, document: plan.document, learningState: plan.learningState, progressRevision: progress?.revision ?? 0 };
    const readback = verifyOperatorSnapshot(proof, snapshot);
    await tx.agentOwnerCommand.update({ where: { id: command.id }, data: {
      state: 'COMMITTED', nativeReceiptRef: command.commandId, commitProof: operatorJson(proof), readback: operatorJson(readback),
    } });
    await tx.agentOwnerTaskFence.update({ where: { taskId: fence.taskId }, data: { status: 'CLOSED' } });
    return proof;
  }

  private readbackFromProof(proof: OwnerJournalProof, snapshot: Awaited<ReturnType<AgentOwnerService['snapshotInTransaction']>>) {
    return verifyOperatorSnapshot(proof, snapshot);
  }

  private async snapshotInTransaction(tx: Prisma.TransactionClient, ownerId: string, planId: string) {
    const plan = await tx.personalRoadmap.findFirst({ where: { id: planId, ownerId } });
    if (!plan) throw operatorError('INTEGRITY_FAILURE', 500);
    const progress = await tx.roadmapProgressState.findUnique({ where: { userId: ownerId } });
    return { ownerId, planId: plan.id, title: plan.title, status: plan.status, planRevision: plan.revision,
      sourceRoadmapId: plan.sourceRoadmapId, document: plan.document, learningState: plan.learningState, progressRevision: progress?.revision ?? 0 };
  }

  private async committedAck(fence: AgentOwnerTaskFence, command: AgentOwnerCommand, replayed: boolean): Promise<OwnerCommandAck> {
    const proof = parseProof(command.commitProof);
    if (!proof || proof.ownerId !== fence.ownerId || proof.taskId !== fence.taskId || proof.commandId !== command.commandId) throw operatorError('INTEGRITY_FAILURE', 500);
    const receipt = await this.owner.lookupPersonalReceipt(fence.ownerId, command.commandId, proof.payloadHash);
    if (!receipt) throw operatorError('INTEGRITY_FAILURE', 500);
    return this.commandAck(fence, command, { ...receipt, replayed }, proof,
      record(command.readback) ? command.readback as unknown as OperatorReadbackOutcome : undefined);
  }

  private commandAck(fence: AgentOwnerTaskFence, command: AgentOwnerCommand, ack: CommandAck, proof: OwnerJournalProof,
    readback?: OperatorReadbackOutcome): OwnerCommandAck {
    return ownerCommandAckSchema.parse({ ...ack, ownerEpoch: proof.ownerEpoch, proofLocator: this.proofLocator(proof), ...(readback ? { readback } : {}) });
  }

  private async command(fence: AgentOwnerTaskFence, operationId: string): Promise<AgentOwnerCommand> {
    const command = await this.prisma.agentOwnerCommand.findFirst({ where: { taskId: fence.taskId, ownerId: fence.ownerId, operationId } });
    if (!command) throw operatorError('NOT_FOUND', 404);
    return command;
  }

  private async fence(taskId: string): Promise<AgentOwnerTaskFence> {
    const fence = await this.prisma.agentOwnerTaskFence.findUnique({ where: { taskId } });
    if (!fence) throw operatorError('NOT_FOUND', 404);
    return fence;
  }

  private ownerActor(fence: AgentOwnerTaskFence, serviceActor: ServiceActor): TaskActor {
    return { userId: fence.ownerId, userRole: 'learner', traceId: serviceActor.traceId };
  }

  private async verifyOwner(actor: TaskActor): Promise<TaskActor> {
    return await this.assertActive(actor) ?? actor;
  }

  private intentActor(intent: VerifiedUserIntent, request: { taskId: string; requestId: string }, purpose: string, path: string): TaskActor {
    if (intent.actorId === '' || intent.taskId !== request.taskId || intent.requestId !== request.requestId
      || intent.purpose !== purpose || intent.method !== 'POST' || intent.path !== path
      || hashSignedBody(intent.body) !== intent.bodyHash || hashSignedBody(request) !== intent.bodyHash) throw operatorError('UNAUTHENTICATED', 401);
    return { userId: intent.actorId, userRole: 'learner', traceId: intent.requestId };
  }

  private assertOwner(fence: AgentOwnerTaskFence, ownerId: string): void {
    if (fence.ownerId !== ownerId) throw operatorError('NOT_FOUND', 404);
  }

  private assertPolicyReady(requireApply = true): void {
    if (!this.policy.enabled || requireApply && !this.policy.allowApply || this.policy.taskTtlMs <= 0) throw operatorError('UNAVAILABLE', 503);
  }

  private async currentOperatorProfile(): Promise<AiCapabilityProfile> {
    if (!this.getOperatorProfile) throw operatorError('UNAVAILABLE', 503);
    try { return await this.getOperatorProfile(); }
    catch { throw operatorError('UNAVAILABLE', 503); }
  }

  private assertCurrentProfile(profile: AiCapabilityProfile): void {
    if (profile.capability !== 'operator-decision' || !profile.enabled || !profile.configured || !profile.termsVersion) {
      throw operatorError('UNAVAILABLE', 503);
    }
  }

  private assertCurrentPolicy(fence: AgentOwnerTaskFence, profile?: AiCapabilityProfile, requireApply = true): void {
    this.assertPolicyReady(requireApply);
    if (fence.manifestVersion !== this.policy.manifestVersion || fence.policyVersion !== this.policy.version) throw operatorError('CONSENT_STALE');
    if (fence.kind === 'GOAL_TO_SKILLS' || fence.kind === 'EDIT_OWNED_ROADMAP') {
      if (!profile) throw operatorError('UNAVAILABLE', 503);
      this.assertCurrentProfile(profile);
      if (fence.profileVersion !== profile.profileVersion) throw operatorError('CONSENT_STALE');
    } else if (fence.profileVersion !== this.policy.profileVersion) throw operatorError('CONSENT_STALE');
  }

  private assertCreateGrant(command: AgentOwnerCommand, now: Date, ownerId: string): void {
    const grant = this.policy.createGrant;
    if (grant && (now.getTime() < Date.parse(grant.startsAt) || now.getTime() >= Date.parse(grant.expiresAt)
      || command.kind !== 'SKILLS' || command.ownerId !== grant.actorId || command.taskId !== grant.taskId
      || command.operationId !== grant.operationId || command.commandId !== grant.commandId
      || command.proposalRevision !== grant.proposalRevision || command.recipeHash !== grant.recipeHash
      || command.effectiveHash !== grant.effectiveHash)) throw operatorError('OUTSIDE_SCOPE', 403);
    const devGrant = this.policy.developmentCreateGrant;
    if (devGrant && command.ownerId !== ownerId) throw operatorError('OUTSIDE_SCOPE', 403);
    if (!isCreateCommandKind(command.kind) && command.state !== 'COMMITTED' && !devGrant) {
      const allowed = this.policy.productionOperations?.some(operation =>
        command.kind === (operation === 'APPEND' ? 'ADD_SKILL' : operation));
      if (!this.policy.allowApply || !allowed
        || command.ownerId !== ownerId || !record(command.recipe) || command.recipe.mode !== command.kind
        || typeof command.recipe.planId !== 'string' || !UUID_PATTERN.test(command.recipe.planId)) {
        throw operatorError('OUTSIDE_SCOPE', 403);
      }
    }
    if (devGrant) {
      if (devGrant.expiresAt && now.getTime() >= Date.parse(devGrant.expiresAt)) throw operatorError('EXPIRED', 410);
      if (now.getTime() < Date.parse(devGrant.startsAt)) {
        throw operatorError('OUTSIDE_SCOPE', 403);
      }
      if (!isCreateCommandKind(command.kind)) {
        const operation = command.kind === 'ADD_SKILL' ? 'APPEND' : command.kind;
        const target = record(command.recipe) ? command.recipe.planId : undefined;
        if (devGrant.operationalOwnerActions?.operations.includes(
          operation as NonNullable<typeof devGrant.operationalOwnerActions>['operations'][number])) {
          if (typeof target !== 'string' || !target) throw operatorError('OUTSIDE_SCOPE', 403);
        } else {
          const taskIndex = devGrant.nativeTaskIds?.indexOf(command.taskId) ?? -1;
          const targetPlanId = taskIndex < 0 ? undefined : devGrant.nativeTargetPlanIds?.[taskIndex];
          if (!devGrant.nativeOperations?.includes(operation as NonNullable<typeof devGrant.nativeOperations>[number])
            || !targetPlanId || target !== targetPlanId) throw operatorError('OUTSIDE_SCOPE', 403);
        }
      }
      if (command.state !== 'PREPARED' && (!command.grantAt || command.grantAt.getTime() < Date.parse(devGrant.startsAt))) {
        throw operatorError('OUTSIDE_SCOPE', 403);
      }
    }
  }

  private assertConsent(fence: AgentOwnerTaskFence, profile?: AiCapabilityProfile, now = new Date()): void {
    if (fence.consentExpiresAt && fence.consentExpiresAt <= now) throw operatorError('CONSENT_STALE');
    if ((fence.kind === 'GOAL_TO_SKILLS' || fence.kind === 'EDIT_OWNED_ROADMAP') && (!profile || fence.consentTermsVersion !== profile.termsVersion
      || fence.consentProfileVersion !== profile.profileVersion)) throw operatorError('CONSENT_STALE');
  }

  private assertWritableFence(fence: AgentOwnerTaskFence, epoch: number, now = new Date()): void {
    if (fence.controlEpoch !== epoch || !['ADMITTED', 'ACTIVE'].includes(fence.status)) throw operatorError('STALE_TASK');
    if (fence.expiresAt <= now) throw operatorError('EXPIRED');
  }

  private assertCurrentWriterPermit(fence: AgentOwnerTaskFence, permit: OwnerWriterPermit, now: Date): void {
    const permitExpiry = new Date(permit.expiresAt);
    if (permit.taskId !== fence.taskId || permit.writerGeneration !== fence.writerGeneration
      || permit.leaseToken !== fence.writerLeaseToken || permit.permitId !== fence.writerPermitId
      || !fence.writerPermitExpiresAt || permitExpiry <= now || fence.writerPermitExpiresAt <= now
      || permitExpiry > fence.writerPermitExpiresAt) throw operatorError('STALE_TASK');
  }

  private commandExpiry(fence: AgentOwnerTaskFence): Date {
    return new Date(Math.min(fence.expiresAt.getTime(), fence.consentExpiresAt?.getTime() ?? Number.MAX_SAFE_INTEGER));
  }

  private admissionResult(fence: AgentOwnerTaskFence, replayed: boolean): OwnerAdmission {
    return ownerAdmissionSchema.parse({ taskId: fence.taskId, requestId: fence.requestId, status: 'QUEUED',
      controlEpoch: fence.controlEpoch, expiresAt: fence.expiresAt.toISOString(), replayed,
      ...nativeAppendBinding(fence.controls),
      ...(fence.kind === 'EDIT_OWNED_ROADMAP' ? { operations: ownerEditOperations(fence.controls) } : {}) });
  }

  private admissionReplay(fence: AgentOwnerTaskFence, request: OwnerAdmissionRequest): OwnerAdmission {
    if (fence.taskId !== request.taskId || fence.requestHash !== request.requestHash || fence.kind !== request.kind
      || fence.profileVersion !== (request.kind === 'ARCHIVE_CREATED_PLAN' ? this.policy.profileVersion : request.profileVersion)
      || fence.sourceTaskId !== (request.kind === 'ARCHIVE_CREATED_PLAN' ? request.sourceTaskId : null)
      || fence.consentTermsVersion !== (request.kind === 'ARCHIVE_CREATED_PLAN' ? null : request.consent.termsVersion)
      || nativeAppendBinding(fence.controls).targetPlanId !== nativeAppendBinding(request).targetPlanId
      || request.kind === 'EDIT_OWNED_ROADMAP' && ownerEditOperations(fence.controls).sort().join(',') !== [...request.operations].sort().join(',')) {
      throw operatorError('REQUEST_MISMATCH');
    }
    return this.admissionResult(fence, true);
  }

  private grantResult(fence: AgentOwnerTaskFence, command: AgentOwnerCommand, replayed: boolean): OwnerGrantAck {
    if (!command.grantExpiresAt || !command.grantControlEpoch) throw operatorError('INTEGRITY_FAILURE', 500);
    return { taskId: fence.taskId, requestId: command.confirmationRequestId!, operationId: command.operationId,
      proposalRevision: command.proposalRevision, controlEpoch: command.grantControlEpoch,
      expiresAt: command.grantExpiresAt.toISOString(), replayed };
  }

  private assertCommandMatches(command: AgentOwnerCommand, request: OwnerConfirmRequest | OwnerExecuteV2Request): void {
    if (('commandId' in request && command.commandId !== request.commandId)
      || command.operationId !== request.operationId || command.proposalRevision !== request.proposalRevision
      || command.recipeHash !== request.recipeHash || command.effectiveHash !== request.effectiveHash
      || command.taskId !== request.taskId) throw operatorError('STALE_PROPOSAL');
  }

  private async lockFence(tx: Prisma.TransactionClient, taskId: string): Promise<AgentOwnerTaskFence> {
    await tx.$queryRaw`SELECT task_id FROM agent_owner_task_fences WHERE task_id = ${taskId} FOR UPDATE`;
    const fence = await tx.agentOwnerTaskFence.findUnique({ where: { taskId } });
    if (!fence) throw operatorError('NOT_FOUND', 404);
    return fence;
  }

  private async lockCommand(tx: Prisma.TransactionClient, ownerId: string, commandId: string): Promise<AgentOwnerCommand> {
    await tx.$queryRaw`SELECT id FROM agent_owner_commands WHERE owner_id = ${ownerId} AND command_id = ${commandId} FOR UPDATE`;
    const command = await tx.agentOwnerCommand.findUnique({ where: { ownerId_commandId: { ownerId, commandId } } });
    if (!command) throw operatorError('NOT_FOUND', 404);
    return command;
  }

  private async lockOperation(tx: Prisma.TransactionClient, taskId: string, ownerId: string, operationId: string): Promise<AgentOwnerCommand> {
    await tx.$queryRaw`SELECT id FROM agent_owner_commands WHERE task_id = ${taskId} AND operation_id = ${operationId} FOR UPDATE`;
    const command = await tx.agentOwnerCommand.findFirst({ where: { taskId, ownerId, operationId } });
    if (!command) throw operatorError('NOT_FOUND', 404);
    return command;
  }

  private proofLocator(proof: OwnerJournalProof): string {
    return personalFingerprint({ ownerId: proof.ownerId, taskId: proof.taskId, commandId: proof.commandId, payloadHash: proof.payloadHash });
  }

  private nativePayloadHash(ownerId: string, command: AgentOwnerCommand): string {
    if (isCreateCommandKind(command.kind)) return personalCommandHash(ownerId, 'CREATE', null, command.recipe);
    if (command.kind === 'ADD_SKILL') {
      const recipe = command.recipe as unknown as Extract<OwnerRecipe, { mode: 'ADD_SKILL' }>;
      const prepared = command.projection as unknown as PreparedSkillAppend;
      return personalCommandHash(ownerId, 'SAVE', recipe.planId, prepared.saveInput);
    }
    if (isOwnerEditMode(command.kind)) {
      const recipe = command.recipe as unknown as OwnerEditRecipeV1 | OwnerItemActionV2 | OwnerStructureEditRecipeV3;
      const prepared = command.projection as unknown as PreparedAgentEdit;
      return personalCommandHash(ownerId, 'SAVE', recipe.planId, prepared.saveInput);
    }
    const recipe = command.recipe as unknown as Extract<OwnerRecipe, { mode: 'ARCHIVE' }>;
    return personalCommandHash(ownerId, 'ARCHIVE', recipe.planId, this.archiveInput(recipe));
  }

  async hasDevelopmentCreateAllowance(_ownerId: string): Promise<boolean> {
    if (!this.policy.allowApply) return false;
    const devGrant = this.policy.developmentCreateGrant;
    if (!devGrant) return true;
    const now = await this.databaseNow(this.prisma);
    if (now.getTime() < Date.parse(devGrant.startsAt) || devGrant.expiresAt && now.getTime() >= Date.parse(devGrant.expiresAt)) {
      return false;
    }
    if (devGrant.maxCreateEffects === undefined) return true;
    const used = await this.prisma.agentOwnerCommand.count({
      where: {
        kind: { in: ['SKILLS', 'COMPOSED_ROADMAP'] },
        grantAt: { gte: new Date(devGrant.startsAt) },
        state: { in: ['CONFIRMED', 'APPLYING', 'COMMITTED', 'UNKNOWN'] },
      },
    });
    return used < devGrant.maxCreateEffects;
  }

  private archiveInput(recipe: Extract<OwnerRecipe, { mode: 'ARCHIVE' }>) {
    return { commandId: recipe.commandId, expectedRevision: recipe.expectedRevision };
  }

}
