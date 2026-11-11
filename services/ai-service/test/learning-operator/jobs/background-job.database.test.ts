import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { PrismaService } from '../../../src/infrastructure/prisma/prisma.service.js';

describe.skipIf(process.env.RUN_DATABASE_TESTS !== 'true')('AI background v2 additive schema', () => {
  it('keeps v1 defaults and enforces v2 delivery, replay, quarantine and atomic rollback', async () => {
    const prisma = new PrismaService();
    const ids = { legacy: randomUUID(), job: randomUUID(), replay: randomUUID(), poison: randomUUID() };
    const rollback = new Error('ROLLBACK_G3_SCHEMA_FIXTURES');
    const job = { schemaVersion: 2, jobId: ids.job, kind: 'RUN_OPERATOR', targetId: randomUUID(),
      targetRevision: 1, deliveryRevision: 1, writerGeneration: 1, profileVersion: 'schema-fixture',
      expiresAt: new Date(Date.now() + 60_000).toISOString() };
    try {
      await expect(prisma.$transaction(async tx => {
        const legacy = await tx.aiAgentJobOutbox.create({ data: { id: ids.legacy,
          dedupeKey: `g3-schema:${ids.legacy}`, job: { kind: 'RECONCILE_OWNER' } } });
        expect(legacy).toMatchObject({ schemaVersion: 1, status: 'PENDING', deliveryState: null,
          deliveryRevision: 1, publishAttempts: 0, executionAttempts: 0, activeDeadlineAt: null });
        const created = await tx.aiAgentJobOutbox.create({ data: { id: ids.job,
          dedupeKey: `v2:RUN_OPERATOR:${job.targetId}:1`, job, schemaVersion: 2, status: 'V2', deliveryState: 'PENDING' } });
        expect(created.boundLeaseToken).toBeNull();
        expect(await tx.aiAgentJobOutbox.count({ where: { status: { in: ['PENDING', 'PUBLISHED'] }, id: ids.job } })).toBe(0);
        await tx.aiBackgroundJobReplay.create({ data: { id: ids.replay, jobId: ids.job, actorId: randomUUID(),
          idempotencyKey: randomUUID(), requestHash: 'a'.repeat(64), fromRevision: 1, toRevision: 2, reasonCode: 'ADMIN_RETRY' } });
        await tx.aiJobQuarantine.create({ data: { id: ids.poison, sourceTopic: 'ai.background.jobs.v2',
          sourcePartition: 0, sourceOffset: '1', payloadHash: 'b'.repeat(64), reasonCode: 'INVALID_ENVELOPE' } });
        const columns = await tx.$queryRaw<Array<{ table_name: string; column_default: string }>>`
          SELECT table_name::text, column_default::text FROM information_schema.columns
          WHERE table_schema = 'public' AND table_name IN ('learning_operator_tasks', 'learning_companion_turns')
            AND column_name = 'background_revision'`;
        expect(columns).toHaveLength(2);
        expect(columns.every(column => column.column_default === '0')).toBe(true);
        throw rollback;
      })).rejects.toBe(rollback);
      expect(await prisma.aiAgentJobOutbox.count({ where: { id: { in: [ids.legacy, ids.job] } } })).toBe(0);
      expect(await prisma.aiBackgroundJobReplay.count({ where: { id: ids.replay } })).toBe(0);
      expect(await prisma.aiJobQuarantine.count({ where: { id: ids.poison } })).toBe(0);
    } finally { await prisma.$disconnect(); }
  });

  it('rejects invalid state, counters and version combinations in the database', async () => {
    const prisma = new PrismaService();
    try {
      for (const patch of [{ schemaVersion: 2, status: 'PENDING', deliveryState: 'PENDING' },
        { schemaVersion: 2, status: 'V2', deliveryState: null },
        { schemaVersion: 1, deliveryState: 'PENDING' },
        { schemaVersion: 3, deliveryState: null },
        { schemaVersion: 2, status: 'V2', deliveryState: 'BOGUS' },
        { schemaVersion: 2, status: 'V2', deliveryState: 'PENDING', deliveryRevision: 0 },
        { schemaVersion: 2, status: 'V2', deliveryState: 'PENDING', publishAttempts: -1 },
        { schemaVersion: 2, status: 'V2', deliveryState: 'PENDING', executionAttempts: -1 }]) {
        const id = randomUUID();
        await expect(prisma.$transaction(async tx => {
          await tx.aiAgentJobOutbox.create({ data: { id, dedupeKey: `g3-invalid:${id}`, job: {}, ...patch } });
          throw new Error('CONSTRAINT_NOT_ENFORCED');
        })).rejects.toThrow(/check constraint/i);
      }
    } finally { await prisma.$disconnect(); }
  });

  it('deduplicates jobs, actor replay keys and poison offsets with restricted replay ownership', async () => {
    const prisma = new PrismaService();
    try {
      for (const boundary of ['job', 'replay', 'quarantine', 'foreign-job'] as const) {
        await expect(prisma.$transaction(async tx => {
          const id = randomUUID();
          const data = { id, dedupeKey: `g3-unique:${id}`, job: {}, schemaVersion: 2, status: 'V2', deliveryState: 'PENDING' };
          await tx.aiAgentJobOutbox.create({ data });
          if (boundary === 'job') {
            await tx.aiAgentJobOutbox.create({ data: { ...data, id: randomUUID() } });
          } else if (boundary === 'quarantine') {
            const poison = { sourceTopic: `fixture:${id}`, sourcePartition: 0, sourceOffset: '1',
              payloadHash: 'a'.repeat(64), reasonCode: 'INVALID_ENVELOPE' };
            await tx.aiJobQuarantine.create({ data: poison });
            await tx.aiJobQuarantine.create({ data: poison });
          } else {
            const replay = { jobId: id, actorId: randomUUID(), idempotencyKey: randomUUID(), requestHash: 'a'.repeat(64),
              fromRevision: 1, toRevision: 2, reasonCode: 'ADMIN_RETRY' };
            if (boundary === 'foreign-job') {
              await tx.aiBackgroundJobReplay.create({ data: { ...replay, jobId: randomUUID() } });
            } else {
              await tx.aiBackgroundJobReplay.create({ data: replay });
              await tx.aiBackgroundJobReplay.create({ data: replay });
            }
          }
          throw new Error('CONSTRAINT_NOT_ENFORCED');
        })).rejects.toMatchObject({ code: boundary === 'foreign-job' ? 'P2003' : 'P2002' });
      }
    } finally { await prisma.$disconnect(); }
  });
});
