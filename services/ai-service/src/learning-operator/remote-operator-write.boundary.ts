import { randomUUID } from 'node:crypto';
import type { AiAgentJob, OwnerDispatchResolution, OwnerDispatchResolutionRequest, OwnerExecuteV2Request, OwnerReceiptResult, OwnerRecoveryEvidence, OwnerWriterPermit, OperatorReadbackOutcome } from '@lms/types';
import { ownerDispatchResolutionSchema, ownerExecuteRequestSchema, ownerExecuteV2RequestSchema, ownerReadbackOutcomeSchema, ownerRecoveryEvidenceSchema } from '@lms/types';
import type { Prisma } from '../generated/prisma/index.js';
import type { PrismaService } from '../infrastructure/prisma/prisma.service.js';
import type { RemoteOwnerClient } from '../integrations/learning/remote-owner.client.js';
import { completeOwnerReconcile, enqueueOwnerReconcile } from './jobs/agent-job-outbox.js';
import { assertOperatorLease, lockOperatorTask, operatorError, operatorJson, type OperatorLease, type TaskActor } from './operator-task.service.js';

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export class OwnerDispatchNotStartedError extends Error {
  constructor(readonly reconciliationPending = false) { super(); }
}

export class RemoteOperatorWriteBoundary {
  private readonly writerPermits = new Map<string, OwnerWriterPermit>();

  constructor(private readonly prisma: PrismaService, readonly owner: RemoteOwnerClient) {}

  private writerPermitKey(lease: OperatorLease): string {
    return `${lease.taskId}:${lease.writerGeneration}:${lease.leaseToken}:${lease.workerSlot}`;
  }

  private clearWriterPermit(lease: OperatorLease, permitId: string): void {
    const key = this.writerPermitKey(lease);
    if (this.writerPermits.get(key)?.permitId === permitId) this.writerPermits.delete(key);
  }

  async execute(actor: TaskActor, taskId: string, operationId: string, lease: OperatorLease): Promise<void> {
    const task = await this.prisma.learningOperatorTask.findFirst({ where: { id: taskId, ownerId: actor.userId } });
    const operation = await this.prisma.learningOperatorOperation.findFirst({ where: { id: operationId, taskId, ownerId: actor.userId } });
    if (!task || !operation || task.currentOperationId !== operation.id) throw operatorError('NOT_FOUND', 404);
    const controls = record(task.controls) ? task.controls : {};
    const controlEpoch = controls.ownerControlEpoch;
    if (!Number.isSafeInteger(controlEpoch) || (controlEpoch as number) < 1) throw operatorError('INTEGRITY_FAILURE', 500);
    const baseRequest = ownerExecuteRequestSchema.parse({ taskId, commandId: operation.commandId, operationId,
      proposalRevision: operation.proposalRevision, recipeHash: operation.recipeHash, effectiveHash: operation.effectiveHash,
      controlEpoch });
    let journaled = false;
    let dispatchStarted = false;
    let recoveryJob: AiAgentJob | undefined;
    let activatedPermit: OwnerWriterPermit | undefined;
    try {
      await this.prisma.$transaction(async tx => {
        const currentTask = await lockOperatorTask(tx, taskId);
        assertOperatorLease(currentTask, lease);
        if (currentTask.status !== 'APPLY_QUEUED' || currentTask.currentOperationId !== operationId) throw operatorError('STALE_TASK');
        const changed = await tx.learningOperatorOperation.updateMany({ where: {
          id: operationId, taskId, ownerId: actor.userId, commandId: baseRequest.commandId, status: 'CONFIRMED',
        }, data: { status: 'APPLYING' } });
        if (changed.count !== 1) throw operatorError('STALE_TASK');
        if (!currentTask.leaseUntil) throw operatorError('STALE_TASK');
        recoveryJob = { kind: 'RECONCILE_OWNER', taskId, operationId,
          recoveryRevision: currentTask.recoveryRevision + 1,
          ownerRequest: ownerExecuteV2RequestSchema.parse({ ...baseRequest, writerPermit: {
            taskId, writerGeneration: lease.writerGeneration, leaseToken: lease.leaseToken,
            permitId: randomUUID(), expiresAt: currentTask.leaseUntil.toISOString(),
          } }) };
        await tx.learningOperatorTask.update({ where: { id: taskId }, data: { recoveryRevision: recoveryJob.recoveryRevision } });
        await enqueueOwnerReconcile(tx, { ...recoveryJob, traceId: actor.traceId });
      });
      journaled = true;
      const dispatchTask = await this.prisma.$transaction(async tx => {
        const currentTask = await lockOperatorTask(tx, taskId);
        assertOperatorLease(currentTask, lease);
        if (currentTask.status !== 'APPLY_QUEUED' || currentTask.currentOperationId !== operationId) throw operatorError('STALE_TASK');
        const current = await tx.learningOperatorOperation.findFirst({ where: { id: operationId, taskId, ownerId: actor.userId } });
        if (!current || current.commandId !== baseRequest.commandId || current.status !== 'APPLYING') throw operatorError('STALE_TASK');
        const authority = await tx.aiRuntimeAuthority.findUnique({ where: { id: 'ai' }, select: { generation: true, state: true } });
        if (!authority || authority.state !== 'ACTIVE' || authority.generation !== lease.writerGeneration) throw operatorError('STALE_TASK');
        return currentTask;
      });
      if (!dispatchTask.leaseUntil) throw operatorError('STALE_TASK');
      const activationRequest = { taskId, requestId: randomUUID(), writerGeneration: lease.writerGeneration,
        leaseToken: lease.leaseToken, permitId: recoveryJob!.ownerRequest.writerPermit.permitId,
        leaseExpiresAt: dispatchTask.leaseUntil.toISOString() };
      const activated = await this.owner.activateWriter(activationRequest, { traceId: actor.traceId });
      if (activated.status !== 'ACTIVE' || activated.taskId !== taskId || activated.writerGeneration !== lease.writerGeneration
        || activated.leaseToken !== lease.leaseToken || activated.permitId !== activationRequest.permitId) throw operatorError('INTEGRITY_FAILURE', 500);
      const permit: OwnerWriterPermit = { taskId, writerGeneration: activated.writerGeneration, leaseToken: activated.leaseToken,
        permitId: activated.permitId, expiresAt: activated.expiresAt };
      activatedPermit = permit;
      this.writerPermits.set(this.writerPermitKey(lease), permit);
      const request = ownerExecuteV2RequestSchema.parse({ ...baseRequest, writerPermit: permit }) satisfies OwnerExecuteV2Request;
      dispatchStarted = true;
      const ack = await this.owner.execute(request, { traceId: actor.traceId });
      this.clearWriterPermit(lease, permit.permitId);
      await this.prisma.$transaction(async (tx) => {
        const currentTask = await lockOperatorTask(tx, taskId);
        assertOperatorLease(currentTask, lease);
        if (currentTask.status !== 'APPLY_QUEUED' || currentTask.currentOperationId !== operationId) throw operatorError('STALE_TASK');
        const current = await tx.learningOperatorOperation.findFirst({ where: { id: operationId, taskId, ownerId: actor.userId } });
        if (!current || current.commandId !== ack.commandId || current.status !== 'APPLYING') throw operatorError('STALE_TASK');
        const updated = await tx.learningOperatorOperation.updateMany({ where: {
          id: operationId, taskId, ownerId: actor.userId, commandId: ack.commandId, status: 'APPLYING',
        }, data: {
          status: 'COMMITTED', planId: ack.planId, receiptKey: ack.proofLocator,
          proof: operatorJson(ack as unknown as Prisma.InputJsonValue),
          ...(ack.readback ? { readback: operatorJson(ack.readback as unknown as Prisma.InputJsonValue) } : {}),
        } });
        if (updated.count !== 1) throw operatorError('STALE_TASK');
        if (recoveryJob) await completeOwnerReconcile(tx, recoveryJob);
      });
    } catch (error) {
      if (activatedPermit) await this.revokePermit(actor, lease, activatedPermit).catch(() => undefined);
      else await this.revokeWriter(actor, lease).catch(() => undefined);
      if (!dispatchStarted) {
        if (!journaled && record(error) && ['STALE_TASK', 'NOT_FOUND'].includes(String(error.code))) throw error;
        // Once the original recovery row may be durable, only its consumer can decide whether Owner activated the permit.
        if (journaled || recoveryJob) throw new OwnerDispatchNotStartedError(journaled);
        await this.prisma.learningOperatorOperation.updateMany({ where: {
          id: operationId, taskId, ownerId: actor.userId, status: 'APPLYING',
          task: { leaseToken: lease.leaseToken, writerGeneration: lease.writerGeneration,
            workerSlot: lease.workerSlot, currentOperationId: operationId },
        }, data: { status: 'CONFIRMED' } }).catch(() => undefined);
        throw new OwnerDispatchNotStartedError();
      }
      // Keep the original command recoverable even if the owner committed before its acknowledgement was lost.
      await this.prisma.learningOperatorOperation.updateMany({ where: {
        id: operationId, taskId, ownerId: actor.userId, status: 'APPLYING',
        task: { leaseToken: lease.leaseToken, writerGeneration: lease.writerGeneration,
          workerSlot: lease.workerSlot, currentOperationId: operationId },
      }, data: { status: 'UNKNOWN' } }).catch(() => undefined);
      throw operatorError('UNKNOWN_OUTCOME');
    }
  }

  async renewWriter(actor: TaskActor, lease: OperatorLease): Promise<void> {
    const key = this.writerPermitKey(lease);
    const permit = this.writerPermits.get(key);
    if (!permit) return;
    try {
      const task = await this.prisma.$transaction(async (tx) => {
        const current = await lockOperatorTask(tx, lease.taskId);
        assertOperatorLease(current, lease);
        const authority = await tx.aiRuntimeAuthority.findUnique({ where: { id: 'ai' }, select: { generation: true, state: true } });
        if (!authority || authority.state !== 'ACTIVE' || authority.generation !== lease.writerGeneration) throw operatorError('STALE_TASK');
        return current;
      });
      if (!task.leaseUntil) throw operatorError('STALE_TASK');
      const renewed = await this.owner.renewWriter({ taskId: lease.taskId, requestId: randomUUID(),
        writerGeneration: permit.writerGeneration, leaseToken: permit.leaseToken, permitId: permit.permitId,
        leaseExpiresAt: task.leaseUntil.toISOString() }, { traceId: actor.traceId });
      if (renewed.status !== 'ACTIVE' || renewed.permitId !== permit.permitId) throw operatorError('STALE_TASK');
      if (this.writerPermits.get(key)?.permitId !== permit.permitId) throw operatorError('STALE_TASK');
      this.writerPermits.set(key, { ...permit, expiresAt: renewed.expiresAt });
    } catch (error) {
      this.clearWriterPermit(lease, permit.permitId);
      throw error;
    }
  }

  async revokeWriter(actor: TaskActor, lease: OperatorLease): Promise<void> {
    const permit = this.writerPermits.get(this.writerPermitKey(lease));
    if (!permit) return;
    await this.revokePermit(actor, lease, permit);
  }

  private async revokePermit(actor: TaskActor, lease: OperatorLease, permit: OwnerWriterPermit): Promise<void> {
    this.clearWriterPermit(lease, permit.permitId);
    await this.owner.revokeWriter({ taskId: lease.taskId, requestId: randomUUID(),
      writerGeneration: permit.writerGeneration, leaseToken: permit.leaseToken, permitId: permit.permitId }, { traceId: actor.traceId });
  }

  async verify(actor: TaskActor, taskId: string, operationId: string): Promise<OperatorReadbackOutcome> {
    const operation = await this.prisma.learningOperatorOperation.findFirst({ where: { id: operationId, taskId, ownerId: actor.userId } });
    if (!operation) throw operatorError('NOT_FOUND', 404);
    const outcome = await this.owner.readback({ traceId: actor.traceId }, taskId, operation.commandId);
    const parsed = ownerReadbackOutcomeSchema.safeParse(outcome);
    if (!parsed.success) throw operatorError('INTEGRITY_FAILURE', 500);
    await this.prisma.learningOperatorOperation.updateMany({ where: { id: operationId, taskId, ownerId: actor.userId },
      data: { readback: operatorJson(parsed.data as unknown as Prisma.InputJsonValue) } });
    return parsed.data;
  }

  async reconcile(actor: TaskActor, taskId: string, operationId: string): Promise<OwnerRecoveryEvidence> {
    const operation = await this.prisma.learningOperatorOperation.findFirst({ where: { id: operationId, taskId, ownerId: actor.userId } });
    if (!operation) throw operatorError('NOT_FOUND', 404);
    const missingReceipt = { status: 'UNKNOWN' as const, commandId: operation.commandId };
    let receipt: OwnerReceiptResult = missingReceipt;
    try { receipt = await this.owner.receipt(taskId, operation.commandId, { traceId: actor.traceId }); }
    catch { /* Readback below remains lookup-only; receipt uncertainty never authorizes execute. */ }
    let readback: OperatorReadbackOutcome = { kind: 'UNKNOWN', reason: 'READBACK_UNAVAILABLE' };
    try { readback = ownerReadbackOutcomeSchema.parse(await this.owner.readback({ traceId: actor.traceId }, taskId, operation.commandId)); }
    catch { /* Keep original receipt evidence and leave the operation unresolved. */ }
    return ownerRecoveryEvidenceSchema.parse({ receipt, readback });
  }

  async resolveDispatch(actor: TaskActor, request: OwnerDispatchResolutionRequest): Promise<OwnerDispatchResolution> {
    return ownerDispatchResolutionSchema.parse(await this.owner.resolveDispatch(request, { traceId: actor.traceId }));
  }
}
