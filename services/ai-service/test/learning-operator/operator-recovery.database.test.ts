import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PrismaService } from '../../src/infrastructure/prisma/prisma.service.js';
import { OperatorTaskService } from '../../src/learning-operator/operator-task.service.js';

const enabled = process.env.RUN_DATABASE_TESTS === 'true';
const prisma = new PrismaService();

describe.skipIf(!enabled)('Operator UNKNOWN recovery against the approved AI Development database', () => {
  let fixture: { taskId: string; operationId: string; attemptId: string; ownerId: string } | undefined;
  let service: OperatorTaskService;
  let generation: number;

  beforeAll(async () => {
    await prisma.$connect();
    const authority = await prisma.aiRuntimeAuthority.findUnique({ where: { id: 'ai' }, select: { generation: true, state: true } });
    if (!authority || authority.state !== 'ACTIVE' || !Number.isSafeInteger(authority.generation)) {
      throw new Error('AI_RUNTIME_AUTHORITY_NOT_ACTIVE; no fixture was written');
    }
    generation = authority.generation;
    service = new OperatorTaskService(prisma, {} as never);
  });

  afterAll(async () => {
    if (fixture) await prisma.$transaction(async tx => {
      await tx.learningOperatorUsageAttempt.deleteMany({ where: { id: fixture!.attemptId, taskId: fixture!.taskId } });
      await tx.learningOperatorOperation.deleteMany({ where: { id: fixture!.operationId, taskId: fixture!.taskId, ownerId: fixture!.ownerId } });
      await tx.learningOperatorTask.deleteMany({ where: { id: fixture!.taskId, ownerId: fixture!.ownerId } });
    });
    await prisma.$disconnect();
  });

  it('reconciles the original command lookup and keeps task, operation, and attempt uncertain', async () => {
    const ownerId = `operator-recovery-db-${randomUUID()}`;
    const taskId = randomUUID();
    const operationId = randomUUID();
    const attemptId = randomUUID();
    const requestId = randomUUID();
    const commandId = randomUUID();
    const now = new Date();
    fixture = { taskId, operationId, attemptId, ownerId };

    await prisma.$transaction(async tx => {
      await tx.learningOperatorTask.create({ data: { id: taskId, ownerId, requestId: randomUUID(), requestHash: 'a'.repeat(64),
        kind: 'GOAL_TO_SKILLS', status: 'UNKNOWN', writerGeneration: generation, currentOperationId: operationId,
        consentVersion: 'fixture-consent', profileVersion: 'fixture-profile', manifestVersion: 'fixture-manifest', policyVersion: 'fixture-policy',
        controls: { ownerControlEpoch: 9 }, outcome: { reason: 'UNKNOWN_OUTCOME' }, payload: { goal: 'bounded recovery fixture' },
        expiresAt: new Date(now.getTime() + 60_000), workingExpiresAt: new Date(now.getTime() + 60_000),
        metadataExpiresAt: new Date(now.getTime() + 120_000) } });
      await tx.learningOperatorOperation.create({ data: { id: operationId, taskId, ownerId, proposalRevision: 1,
        kind: 'SKILLS', recipeHash: 'b'.repeat(64), effectiveHash: 'c'.repeat(64), sourceFingerprint: 'd'.repeat(64),
        documentHash: 'e'.repeat(64), initStateHash: 'f'.repeat(64), commandId, status: 'UNKNOWN' } });
      await tx.learningOperatorUsageAttempt.create({ data: { id: attemptId, taskId, attemptNumber: 1, requestId: randomUUID(),
        profileVersion: 'fixture-profile', pricingVersion: 'fixture-pricing', dispatchDay: now,
        reservedUsdMicros: 0n, status: 'UNKNOWN', deadlineAt: new Date(now.getTime() + 60_000), outcome: 'DISPATCH_UNKNOWN' } });
    });

    const reconcileOriginalCommand = async (actualOperationId: string) => {
      expect(actualOperationId).toBe(operationId);
      return { receipt: { status: 'UNKNOWN' as const, commandId },
        readback: { kind: 'UNKNOWN' as const, reason: 'READBACK_UNAVAILABLE' as const } };
    };
    const result = await service.recover({ userId: ownerId, userRole: 'learner', traceId: 'fixture-recovery' }, taskId,
      { requestId, expectedTaskRevision: 1 }, reconcileOriginalCommand);
    const [task, operation, attempt] = await Promise.all([
      prisma.learningOperatorTask.findUniqueOrThrow({ where: { id: taskId } }),
      prisma.learningOperatorOperation.findUniqueOrThrow({ where: { id: operationId } }),
      prisma.learningOperatorUsageAttempt.findUniqueOrThrow({ where: { id: attemptId } }),
    ]);

    expect(result).toMatchObject({ action: 'UNRESOLVED', task: { status: 'UNKNOWN', currentOperationId: operationId } });
    expect(task).toMatchObject({ status: 'UNKNOWN', taskRevision: 2, currentOperationId: operationId });
    expect(operation.status).toBe('UNKNOWN');
    expect(attempt.status).toBe('UNKNOWN');
  }, 30_000);
});
