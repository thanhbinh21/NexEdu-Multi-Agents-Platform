import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { OperatorBudgetService, type OperatorBudgetConfig } from '../../src/learning-operator/operator-budget.service.js';
import { PrismaService } from '../../src/prisma/prisma.service.js';
import { OperatorTaskService } from '../../src/learning-operator/operator-task.service.js';
import { technicalPolicy } from './fixtures.js';

const ownerId = `operator-budget-${randomUUID()}`;
const testConfig: OperatorBudgetConfig = {
  enabled: true, profileVersion: 'budget-fixture-v1', pricingVersion: 'budget-prices-v1',
  maxInputTokens: 12_000, maxOutputTokens: 2_000, inputMicrosPerMillion: 150_000n,
  outputMicrosPerMillion: 600_000n, maxTaskUsdMicros: 6_500n, maxActorDailyUsdMicros: 20_000n,
  maxGlobalDailyUsdMicros: 100_000_000n, maxBatchUsdMicros: 20_000n, reservationTtlMs: 30_000, maxCalls: 8,
};
describe.skipIf(process.env.RUN_DATABASE_TESTS !== 'true')('operator budget database accounting', () => {
  let prisma: PrismaService;
  let budget: OperatorBudgetService;
  let taskId: string | undefined;
  let secondTaskId: string | undefined;
  let actorDay: Date;
  let lease: { taskId: string; ownerId: string; leaseToken: number; workerSlot: number } | undefined;
  const actualCost = 3_000n;

  beforeAll(async () => {
    prisma = new PrismaService();
    budget = new OperatorBudgetService(prisma, testConfig);
    const now = new Date();
    actorDay = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  });

  afterAll(async () => {
    if (!prisma) return;
    const attempts = taskId ? await prisma.learningOperatorUsageAttempt.findMany({ where: { taskId } }) : [];
    const reserved = attempts.filter(attempt => ['PENDING', 'UNKNOWN'].includes(attempt.status))
      .reduce((sum, attempt) => sum + attempt.reservedUsdMicros, 0n);
    const actual = attempts.reduce((sum, attempt) => sum + (attempt.actualUsdMicros ?? 0n), 0n);
    const global = taskId ? await prisma.learningOperatorDailyUsage.findUnique({ where: { scopeKey_day: { scopeKey: 'global', day: actorDay } } }) : null;
    const actor = taskId ? await prisma.learningOperatorDailyUsage.findUnique({ where: { scopeKey_day: { scopeKey: `actor:${ownerId}`, day: actorDay } } }) : null;
    if (global && (reserved || actual)) await prisma.learningOperatorDailyUsage.update({ where: { id: global.id }, data: {
      reservedUsdMicros: { decrement: reserved }, actualUsdMicros: { decrement: actual },
    } });
    if (actor && (reserved || actual)) await prisma.learningOperatorDailyUsage.update({ where: { id: actor.id }, data: {
      reservedUsdMicros: { decrement: reserved }, actualUsdMicros: { decrement: actual },
    } });
    if (taskId || secondTaskId) await prisma.learningOperatorTask.deleteMany({ where: { id: { in: [taskId, secondTaskId].filter((id): id is string => Boolean(id)) } } });
    if (actor && reserved === 0n && actual === 0n) await prisma.learningOperatorDailyUsage.delete({ where: { id: actor.id } });
    await prisma.$disconnect();
  });

  it('reserves parallel calls under the task cap and settles each exactly once', async () => {
    const occupiedSlots = new Set((await prisma.learningOperatorTask.findMany({ where: { workerSlot: { not: null } }, select: { workerSlot: true } })).map(task => task.workerSlot));
    const workerSlot = [1, 2].find(slot => !occupiedSlots.has(slot));
    expect(workerSlot, 'a free worker slot is required for the mandatory database accounting case').toBeDefined();
    if (!workerSlot) throw new Error('No free worker slot for database accounting test');
    const now = new Date();
    const task = await prisma.learningOperatorTask.create({ data: {
      id: randomUUID(), ownerId, requestId: randomUUID(), requestHash: 'budget-fixture', kind: 'GOAL_TO_SKILLS',
      status: 'RUNNING', profileVersion: testConfig.profileVersion, consentVersion: testConfig.profileVersion,
      manifestVersion: 'budget-manifest-v1', policyVersion: 'budget-policy-v1', workerSlot,
      leaseToken: 1, decisionCount: 1, leaseUntil: new Date(now.getTime() + 30_000), heartbeatAt: now, segmentStartedAt: now,
      expiresAt: new Date(now.getTime() + 86_400_000), workingExpiresAt: new Date(now.getTime() + 604_800_000),
      metadataExpiresAt: new Date(now.getTime() + 2_592_000_000),
    } });
    taskId = task.id;
    lease = { taskId: task.id, ownerId, leaseToken: task.leaseToken, workerSlot };
    const requestIds = [randomUUID(), randomUUID(), randomUUID()];
    const reservations = await Promise.allSettled(requestIds.map(requestId => budget.reserveAttempt(lease!, requestId)));
    expect(reservations.filter(result => result.status === 'fulfilled')).toHaveLength(2);
    expect(reservations.filter(result => result.status === 'rejected')).toHaveLength(1);
    const attempts = reservations.flatMap(result => result.status === 'fulfilled' ? [result.value] : []);
    expect(attempts.every(attempt => attempt.shouldDispatch)).toBe(true);
    const local = attempts[0]!;
    expect(await budget.settleAttempt(local.id, { inputTokens: 0, outputTokens: 0 }, 'NOT_DISPATCHED')).toBe('SETTLED');
    expect(await prisma.learningOperatorUsageAttempt.findUniqueOrThrow({ where: { id: local.id } }))
      .toMatchObject({ status: 'SETTLED', outcome: 'NOT_DISPATCHED', actualUsdMicros: 0n });
    attempts[0] = await budget.reserveAttempt(lease, randomUUID());
    const first = await prisma.learningOperatorUsageAttempt.findUniqueOrThrow({ where: { id: attempts[0]!.id } });
    const replay = await budget.reserveAttempt(lease, first.requestId);
    expect(replay.shouldDispatch).toBe(false);
    expect(await budget.settleAttempt(attempts[0]!.id, { inputTokens: 12_001, outputTokens: 2_000 })).toBe('ANOMALY');
    expect(await budget.settleAttempt(attempts[1]!.id, undefined)).toBe('UNKNOWN');
    expect(await budget.settleAttempt(attempts[0]!.id, { inputTokens: 12_001, outputTokens: 2_000 })).toBe('SETTLED');
    expect(await budget.settleAttempt(attempts[1]!.id, { inputTokens: 12_000, outputTokens: 2_000 })).toBe('UNKNOWN');
    expect(await budget.settleAttempt(attempts[1]!.id, { inputTokens: 0, outputTokens: 0 }, 'NOT_DISPATCHED')).toBe('UNKNOWN');
    await prisma.learningOperatorUsageAttempt.update({ where: { id: attempts[1]!.id }, data: { status: 'PENDING', deadlineAt: new Date(0) } });
    await new OperatorTaskService(prisma, { ...technicalPolicy([ownerId]), enabled: false, metadataTtlMs: 0 }).cleanupExpired();
    expect(await prisma.learningOperatorUsageAttempt.findUniqueOrThrow({ where: { id: attempts[1]!.id } }))
      .toMatchObject({ status: 'UNKNOWN', reservedUsdMicros: actualCost, outcome: 'DISPATCH_DEADLINE_EXPIRED' });
    await expect(budget.reserveAttempt({ ...lease, taskId: task.id }, randomUUID()))
      .rejects.toMatchObject({ code: 'UNKNOWN_OUTCOME' });
    await prisma.learningOperatorTask.update({ where: { id: task.id }, data: { status: 'PARTIAL', workerSlot: null, leaseUntil: null } });
    const second = await prisma.learningOperatorTask.create({ data: {
      id: randomUUID(), ownerId, requestId: randomUUID(), requestHash: 'budget-profile-block-fixture', kind: 'GOAL_TO_SKILLS',
      status: 'RUNNING', profileVersion: testConfig.profileVersion, consentVersion: testConfig.profileVersion,
      manifestVersion: 'budget-manifest-v1', policyVersion: 'budget-policy-v1', workerSlot,
      leaseToken: 1, decisionCount: 1, leaseUntil: new Date(now.getTime() + 30_000), heartbeatAt: now, segmentStartedAt: now,
      expiresAt: new Date(now.getTime() + 86_400_000), workingExpiresAt: new Date(now.getTime() + 604_800_000),
      metadataExpiresAt: new Date(now.getTime() + 2_592_000_000),
    } });
    secondTaskId = second.id;
    await expect(budget.reserveAttempt({ ...lease, taskId: second.id }, randomUUID()))
      .rejects.toMatchObject({ code: 'UNAVAILABLE' });
    expect(await prisma.learningOperatorTask.findUniqueOrThrow({ where: { id: task.id } })).toMatchObject({ reservedUsdMicros: actualCost, actualUsdMicros: actualCost + 1n });
  }, 60_000);
});
