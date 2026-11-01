import type { OwnerExecuteRequest, OperatorReadbackOutcome } from '@lms/types';
import { ownerExecuteRequestSchema, ownerReadbackOutcomeSchema } from '@lms/types';
import type { Prisma } from '../generated/prisma/index.js';
import type { PrismaService } from '../prisma/prisma.service.js';
import type { RemoteOwnerClient } from '../owner/remote-owner.client.js';
import { assertOperatorLease, lockOperatorTask, operatorError, operatorJson, type OperatorLease, type TaskActor } from './operator-task.service.js';

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export class OwnerDispatchNotStartedError extends Error {}

export class RemoteOperatorWriteBoundary {
  constructor(private readonly prisma: PrismaService, readonly owner: RemoteOwnerClient) {}

  async execute(actor: TaskActor, taskId: string, operationId: string, lease: OperatorLease): Promise<void> {
    const task = await this.prisma.learningOperatorTask.findFirst({ where: { id: taskId, ownerId: actor.userId } });
    const operation = await this.prisma.learningOperatorOperation.findFirst({ where: { id: operationId, taskId, ownerId: actor.userId } });
    if (!task || !operation || task.currentOperationId !== operation.id) throw operatorError('NOT_FOUND', 404);
    const controls = record(task.controls) ? task.controls : {};
    const controlEpoch = controls.ownerControlEpoch;
    if (!Number.isSafeInteger(controlEpoch) || (controlEpoch as number) < 1) throw operatorError('INTEGRITY_FAILURE', 500);
    const request = ownerExecuteRequestSchema.parse({ taskId, commandId: operation.commandId, operationId,
      proposalRevision: operation.proposalRevision, recipeHash: operation.recipeHash, effectiveHash: operation.effectiveHash,
      controlEpoch }) satisfies OwnerExecuteRequest;
    let journaled = false;
    try {
      await this.prisma.$transaction(async tx => {
        const currentTask = await lockOperatorTask(tx, taskId);
        assertOperatorLease(currentTask, lease);
        if (currentTask.status !== 'APPLY_QUEUED' || currentTask.currentOperationId !== operationId) throw operatorError('STALE_TASK');
        const changed = await tx.learningOperatorOperation.updateMany({ where: {
          id: operationId, taskId, ownerId: actor.userId, commandId: request.commandId, status: 'CONFIRMED',
        }, data: { status: 'APPLYING' } });
        if (changed.count !== 1) throw operatorError('STALE_TASK');
      });
      journaled = true;
      const ack = await this.owner.execute(request, { traceId: actor.traceId });
      await this.prisma.$transaction(async (tx) => {
        const current = await tx.learningOperatorOperation.findFirst({ where: { id: operationId, taskId, ownerId: actor.userId } });
        if (!current || current.commandId !== ack.commandId) throw operatorError('INTEGRITY_FAILURE', 500);
        await tx.learningOperatorOperation.update({ where: { id: operationId }, data: {
          status: 'COMMITTED', planId: ack.planId, receiptKey: ack.proofLocator,
          proof: operatorJson(ack as unknown as Prisma.InputJsonValue),
          ...(ack.readback ? { readback: operatorJson(ack.readback as unknown as Prisma.InputJsonValue) } : {}),
        } });
      });
    } catch (error) {
      if (!journaled) {
        if (record(error) && ['STALE_TASK', 'NOT_FOUND'].includes(String(error.code))) throw error;
        await this.prisma.learningOperatorOperation.updateMany({ where: {
          id: operationId, taskId, ownerId: actor.userId, status: 'APPLYING',
          task: { leaseToken: lease.leaseToken, writerGeneration: lease.writerGeneration },
        }, data: { status: 'CONFIRMED' } }).catch(() => undefined);
        throw new OwnerDispatchNotStartedError();
      }
      // Keep the original command recoverable even if the owner committed before its acknowledgement was lost.
      await this.prisma.learningOperatorOperation.updateMany({ where: {
        id: operationId, taskId, ownerId: actor.userId, status: 'APPLYING',
      }, data: { status: 'UNKNOWN' } }).catch(() => undefined);
      throw operatorError('UNKNOWN_OUTCOME');
    }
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
}
