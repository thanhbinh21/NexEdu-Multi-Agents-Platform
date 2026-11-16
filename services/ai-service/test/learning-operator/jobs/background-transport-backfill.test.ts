import { randomUUID } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import { Prisma } from '../../../src/generated/prisma/index.js';
import { backfillAiBackgroundTargets, parseBackgroundBackfillArgs } from '../../../src/learning-operator/jobs/background-transport-backfill.js';

function targetTransaction(target: 'task' | 'turn') {
  const id = randomUUID();
  const expiresAt = new Date(Date.now() + 60_000);
  const task = { id, backgroundRevision: 0, status: 'QUEUED', workerSlot: null, leaseUntil: null,
    currentOperationId: null, writerGeneration: 3, expiresAt, workingExpiresAt: expiresAt, checkpoint: null,
    outcome: null, leaseToken: 0, profileVersion: 'fixture' };
  const turn = { id, conversationId: randomUUID(), backgroundRevision: 0, status: 'QUEUED', workerSlot: null,
    leaseUntil: null, writerGeneration: 3, dispatchState: 'NOT_SENT', usageJournal: null, leaseToken: 0,
    payloadExpiresAt: expiresAt, conversation: { status: 'ACTIVE', payloadExpiresAt: expiresAt, profileVersion: 'fixture' } };
  const updateMany = vi.fn(async () => ({ count: 1 }));
  const outboxCreateMany = vi.fn(async ({ data }: { data: { id: string; job: unknown } }) => {
    Object.assign(outboxRow, { id: data.id, job: data.job, deliveryRevision: 1 });
    return { count: 1 };
  });
  const outboxRow: Record<string, unknown> = {};
  const tx = {
    $executeRaw: vi.fn(async () => undefined),
    $queryRaw: vi.fn(async () => [{ state: 'ACTIVE', generation: 3, lane: 'KAFKA' }]),
    learningOperatorTask: { findUnique: vi.fn(async () => task), updateMany },
    learningOperatorUsageAttempt: { findMany: vi.fn(async () => []) },
    learningCompanionTurn: { findUnique: vi.fn(async () => target === 'turn' ? turn : { conversationId: turn.conversationId }), updateMany },
    aiAgentJobOutbox: {
      findUnique: vi.fn(async () => Object.keys(outboxRow).length ? outboxRow : null),
      createMany: outboxCreateMany,
    },
  };
  const prisma = { $transaction: vi.fn(async (work: (client: typeof tx) => Promise<unknown>) => work(tx)) };
  return { id, prisma, tx, task, turn };
}

describe('AI background transport backfill', () => {
  it('limits input to 100 unique exact target IDs', () => {
    const ids = Array.from({ length: 101 }, () => randomUUID());
    expect(() => parseBackgroundBackfillArgs(['--generation', '3', ...ids.flatMap(id => ['--task', id])]))
      .toThrow('INVALID_BACKFILL_ARGUMENTS');
    expect(() => parseBackgroundBackfillArgs(['--generation', '3', '--task', ids[0]!, '--turn', ids[0]!]))
      .toThrow('INVALID_BACKFILL_ARGUMENTS');
  });

  it('compares the observed Operator checkpoint in the backfill CAS', async () => {
    const fixture = targetTransaction('task');
    await backfillAiBackgroundTargets(fixture.prisma as never,
      { expectedGeneration: 3, taskIds: [fixture.id], turnIds: [], apply: true });

    expect(fixture.tx.learningOperatorTask.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ checkpoint: { equals: Prisma.DbNull } }),
    }));
  });

  it('requires the Companion usage journal to remain database null in the backfill CAS', async () => {
    const fixture = targetTransaction('turn');
    await backfillAiBackgroundTargets(fixture.prisma as never,
      { expectedGeneration: 3, taskIds: [], turnIds: [fixture.id], apply: true });

    expect(fixture.tx.learningCompanionTurn.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ usageJournal: { equals: Prisma.DbNull } }),
    }));
  });
});
