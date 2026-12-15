import { randomUUID } from 'node:crypto';
import { serviceBodyHash } from '@lms/nestjs-common';
import type { PrismaService } from '../infrastructure/prisma/prisma.service.js';
import type { Prisma } from '../generated/prisma/index.js';
import { operatorError } from '../learning-operator/operator-task.service.js';

type InferenceReservationIntent = {
  requestId: string; runId: string; logicalStepId: string; ownerId: string; runRevision: number; workflowEpoch: number; deadlineAt?: string;
};

export class UnifiedRunLedger {
  constructor(private readonly prisma: PrismaService) {}

  async cancelQueuedRunIn(tx: Prisma.TransactionClient, input: { runId: string; turnId: string; ownerId: string;
    conversationId: string; sessionId?: string; terminalStatus?: 'CANCELLED' | 'FAILED' | 'EXPIRED';
    expectedRunStatus?: 'QUEUED' | 'RUNNING';
    runFence?: { revision: number; workflowEpoch: number; writerGeneration: number };
    capacityWaitProof?: { jobId: string; targetRevision: number; deliveryRevision?: number; leaseToken: number; writerGeneration: number } }) {
    const expectedRunStatus = input.expectedRunStatus ?? 'QUEUED';
    await tx.$queryRaw`SELECT id FROM ai_unified_runs WHERE id = ${input.runId} FOR UPDATE`;
    const run = await tx.aiUnifiedRun.findUnique({ where: { id: input.runId } });
    if (!run || run.id !== input.runId || run.turnId !== input.turnId || run.ownerId !== input.ownerId
      || run.conversationId !== input.conversationId || run.status !== expectedRunStatus
      || expectedRunStatus === 'RUNNING' && (!input.runFence || run.revision !== input.runFence.revision
        || run.workflowEpoch !== input.runFence.workflowEpoch || run.writerGeneration !== input.runFence.writerGeneration)
      || !['MAIN', 'STUDY'].includes(run.purpose)
      || input.sessionId !== undefined && run.sessionId !== input.sessionId) return undefined;
    if (input.capacityWaitProof) {
      const outbox = await tx.aiAgentJobOutbox.findUnique({ where: { id: input.capacityWaitProof.jobId },
        select: { deliveryState: true, deliveryRevision: true, boundLeaseToken: true, boundWriterGeneration: true, lastErrorCode: true, job: true } });
      const job = outbox?.job && typeof outbox.job === 'object' && !Array.isArray(outbox.job)
        ? outbox.job as Record<string, unknown> : undefined;
      if (outbox?.deliveryState !== 'CLAIMED' || outbox.boundLeaseToken !== input.capacityWaitProof.leaseToken
        || outbox.boundWriterGeneration !== input.capacityWaitProof.writerGeneration || outbox.lastErrorCode !== 'CAPACITY_WAIT'
        || input.capacityWaitProof.deliveryRevision !== undefined && outbox.deliveryRevision !== input.capacityWaitProof.deliveryRevision
        || job?.kind !== 'RUN_COMPANION' || job.targetId !== input.turnId
        || job.targetRevision !== input.capacityWaitProof.targetRevision
        || job.writerGeneration !== input.capacityWaitProof.writerGeneration) return undefined;
    }

    const steps = await tx.aiRunStepReservation.findMany({ where: { runId: run.id } });
    const reserved = steps.filter(step => step.status === 'RESERVED');
    let dispatchState: 'NOT_SENT' | 'SENT' | 'UNKNOWN' = steps.some(step => step.status === 'SETTLED') ? 'SENT' : 'NOT_SENT';
    if (reserved.length > 1 || steps.some(step => !['RESERVED', 'SETTLED', 'NOT_SENT'].includes(step.status))) {
      dispatchState = 'UNKNOWN';
    }
    for (const step of reserved) {
      if (!step.providerRequestId || step.providerAttemptId !== null || await tx.aiProviderRequest.findUnique({ where: { callerService_requestId: {
        callerService: 'ai-service', requestId: step.providerRequestId,
      } }, select: { id: true } })) {
        dispatchState = 'UNKNOWN';
        break;
      }
    }
    if (dispatchState !== 'UNKNOWN') {
      for (const step of reserved) await this.settleInferenceIn(tx, step.providerRequestId!, 'NOT_SENT');
    }
    const status = dispatchState === 'UNKNOWN' ? 'UNKNOWN' : input.terminalStatus ?? 'CANCELLED';
    const changed = await tx.aiUnifiedRun.updateMany({ where: { id: run.id, ownerId: input.ownerId,
      conversationId: input.conversationId, turnId: input.turnId, status: expectedRunStatus, revision: run.revision,
      workflowEpoch: run.workflowEpoch, writerGeneration: run.writerGeneration },
      data: { status, revision: { increment: 1 }, workflowEpoch: { increment: 1 } } });
    if (changed.count !== 1) throw operatorError('STALE_TASK');
    return { status, dispatchState } as const;
  }

  async reconcileKnownStudyFailure(ownerId: string, conversationId: string, turnId: string): Promise<boolean> {
    return this.prisma.$transaction(async tx => {
      const snapshot = await tx.aiUnifiedRun.findUnique({ where: { turnId } });
      if (!snapshot || snapshot.ownerId !== ownerId || snapshot.conversationId !== conversationId
        || snapshot.turnId !== turnId || snapshot.purpose !== 'STUDY' || snapshot.status !== 'UNKNOWN' || !snapshot.sessionId) return false;
      await tx.$queryRaw`SELECT id FROM ai_unified_runs WHERE id = ${snapshot.id} FOR UPDATE`;
      const run = await tx.aiUnifiedRun.findUnique({ where: { id: snapshot.id } });
      if (!run || run.status !== 'UNKNOWN' || run.sessionId !== snapshot.sessionId) return false;
      const steps = await tx.aiRunStepReservation.findMany({ where: { runId: run.id } });
      if (steps.length !== 1) return false;
      const step = steps[0]!;
      if (step.status !== 'UNKNOWN' || !step.providerRequestId || step.generateCount !== 1 || run.reservedGenerates < 1) return false;
      const provider = await tx.aiProviderRequest.findUnique({ where: { callerService_requestId: {
        callerService: 'ai-service', requestId: step.providerRequestId } }, include: { attempts: true } });
      if (!provider || provider.status !== 'FAILED' || provider.inputHash !== step.requestHash
        || !provider.result || typeof provider.result !== 'object' || Array.isArray(provider.result)) return false;
      const result = provider.result as { reason?: unknown; usage?: { inputTokens?: unknown; outputTokens?: unknown } };
      if (result.reason !== 'PROVIDER_RESPONSE_INVALID' || provider.attempts.length !== 1) return false;
      const attempt = provider.attempts[0]!;
      if (attempt.phase !== 'GENERATE' || attempt.dispatchState !== 'SETTLED'
        || !Number.isSafeInteger(attempt.observedInputTokens) || attempt.observedInputTokens! < 0
        || !Number.isSafeInteger(attempt.observedOutputTokens) || attempt.observedOutputTokens! < 0
        || result.usage?.inputTokens !== attempt.observedInputTokens || result.usage?.outputTokens !== attempt.observedOutputTokens) return false;
      await tx.$queryRaw`SELECT id FROM ai_study_sessions WHERE id = ${run.sessionId} FOR UPDATE`;
      const session = await tx.aiStudySession.findUnique({ where: { id: run.sessionId! } });
      const turn = await tx.learningCompanionTurn.findUnique({ where: { id: turnId } });
      if (!session || session.ownerId !== ownerId || session.conversationId !== conversationId || session.status !== 'CANCELLED'
        || session.reservedGenerates < 1 || !turn || turn.ownerId !== ownerId || turn.conversationId !== conversationId
        || turn.status !== 'UNKNOWN') return false;
      const changed = await tx.aiRunStepReservation.updateMany({ where: { id: step.id, status: 'UNKNOWN' },
        data: { status: 'SETTLED', settledAt: new Date() } });
      if (changed.count !== 1) return false;
      const debit = { reservedGenerates: { decrement: 1 }, usedGenerates: { increment: 1 } };
      await tx.aiUnifiedRun.update({ where: { id: run.id }, data: { ...debit, status: 'FAILED' } });
      await tx.aiStudySession.update({ where: { id: session.id }, data: debit });
      await tx.learningCompanionTurn.update({ where: { id: turn.id }, data: {
        status: 'FAILED', dispatchState: 'SENT', reason: 'PROVIDER_RESPONSE_INVALID', revision: { increment: 1 } } });
      return true;
    }, { timeout: 15_000 });
  }

  async reserveInference<T extends InferenceReservationIntent>(intent: T,
    validate?: (tx: Prisma.TransactionClient) => Promise<void>) {
    return this.prisma.$transaction(async tx => {
      if (validate) await validate(tx);
      return this.reserveInferenceIn(tx, intent);
    }, { timeout: 15_000 });
  }

  async reserveInferenceIn<T extends InferenceReservationIntent>(tx: Prisma.TransactionClient, intent: T) {
    const requestHash = serviceBodyHash(intent);
      await tx.$queryRaw`SELECT id FROM ai_unified_runs WHERE id = ${intent.runId} FOR UPDATE`;
      const run = await tx.aiUnifiedRun.findUnique({ where: { id: intent.runId } });
      if (!run || run.ownerId !== intent.ownerId) throw operatorError('NOT_FOUND', 404);
      const prior = await tx.aiRunStepReservation.findUnique({ where: { runId_logicalStepId: { runId: run.id, logicalStepId: intent.logicalStepId } } });
      if (prior) {
        if (prior.requestHash !== requestHash || prior.providerRequestId !== intent.requestId) throw operatorError('REQUEST_MISMATCH');
        return prior;
      }
      if (run.status !== 'RUNNING' || run.revision !== intent.runRevision || run.workflowEpoch !== intent.workflowEpoch || run.tombstonedAt) {
        throw operatorError('STALE_TASK');
      }
      const now = new Date();
      const requestedDeadlineMs = intent.deadlineAt ? Date.parse(intent.deadlineAt) : NaN;
      const effectiveDeadline = intent.logicalStepId === 'study-child' && Number.isFinite(requestedDeadlineMs)
        ? new Date(Math.max(run.deadlineAt.getTime(), requestedDeadlineMs))
        : run.deadlineAt;
      if (effectiveDeadline <= now) throw operatorError('EXPIRED');
      if (run.reservedGenerates + run.usedGenerates >= run.maxGenerates) throw operatorError('QUOTA_EXCEEDED', 429);
      if (run.sessionId) {
        await tx.$queryRaw`SELECT id FROM ai_study_sessions WHERE id = ${run.sessionId} FOR UPDATE`;
        const session = await tx.aiStudySession.findUnique({ where: { id: run.sessionId } });
        if (!session || session.ownerId !== run.ownerId || session.conversationId !== run.conversationId
          || session.status !== 'ACTIVE' || session.revision !== run.sessionRevision || session.stage !== run.sessionStage
          || session.sourcePacketHash !== run.sourcePacketHash || session.payloadExpiresAt <= now || session.tombstonedAt) throw operatorError('STALE_TASK');
        if (session.reservedGenerates + session.usedGenerates >= session.maxGenerates) throw operatorError('QUOTA_EXCEEDED', 429);
        await tx.aiStudySession.update({ where: { id: session.id }, data: { reservedGenerates: { increment: 1 } } });
      }
      await tx.aiUnifiedRun.update({ where: { id: run.id }, data: { reservedGenerates: { increment: 1 } } });
      const snapshotSource = intent as {
        purpose?: unknown;
        taskClass?: unknown;
        outputSchemaRef?: unknown;
        maxOutputTokens?: unknown;
        contextHash?: unknown;
        messages?: unknown;
      };
      const inputSnapshot = snapshotSource.messages !== undefined ? ({
        purpose: snapshotSource.purpose ?? null,
        taskClass: snapshotSource.taskClass ?? null,
        outputSchemaRef: snapshotSource.outputSchemaRef ?? null,
        ...(Number.isSafeInteger(snapshotSource.maxOutputTokens) && Number(snapshotSource.maxOutputTokens) > 0
          ? { maxOutputTokens: snapshotSource.maxOutputTokens } : {}),
        contextHash: snapshotSource.contextHash ?? null,
        messages: snapshotSource.messages,
      } as Prisma.InputJsonValue) : undefined;
      return tx.aiRunStepReservation.create({ data: { id: randomUUID(), runId: run.id, logicalStepId: intent.logicalStepId,
        requestHash, generateCount: 1, status: 'RESERVED', providerRequestId: intent.requestId,
        ...(inputSnapshot !== undefined ? { inputSnapshot } : {}) } });
  }

  async settleInference(providerRequestId: string, certainty: 'NOT_SENT' | 'SETTLED' | 'UNKNOWN') {
    return this.prisma.$transaction(tx => this.settleInferenceIn(tx, providerRequestId, certainty), { timeout: 15_000 });
  }

  async settleInferenceIn(tx: Prisma.TransactionClient, providerRequestId: string, certainty: 'NOT_SENT' | 'SETTLED' | 'UNKNOWN') {
      const step = await tx.aiRunStepReservation.findUnique({ where: { providerRequestId } });
      if (!step) throw operatorError('NOT_FOUND', 404);
      await tx.$queryRaw`SELECT id FROM ai_unified_runs WHERE id = ${step.runId} FOR UPDATE`;
      const run = await tx.aiUnifiedRun.findUnique({ where: { id: step.runId } });
      if (!run) throw operatorError('NOT_FOUND', 404);
      const current = await tx.aiRunStepReservation.findUnique({ where: { id: step.id } });
      if (!current || !['RESERVED', 'SENT'].includes(current.status)) return;
      const outcome = certainty === 'NOT_SENT' && current.status === 'SENT' ? 'UNKNOWN' : certainty;
      const changed = await tx.aiRunStepReservation.updateMany({ where: { id: step.id, status: current.status },
        data: { status: outcome, ...(outcome === 'UNKNOWN' ? {} : { settledAt: new Date() }) } });
      if (changed.count !== 1 || outcome === 'UNKNOWN') return;
      const debit = { reservedGenerates: { decrement: step.generateCount },
        ...(outcome === 'SETTLED' ? { usedGenerates: { increment: step.generateCount } } : {}) };
      await tx.aiUnifiedRun.update({ where: { id: run.id }, data: debit });
      if (run.sessionId) {
        await tx.$queryRaw`SELECT id FROM ai_study_sessions WHERE id = ${run.sessionId} FOR UPDATE`;
        await tx.aiStudySession.update({ where: { id: run.sessionId }, data: debit });
      }
  }
}
