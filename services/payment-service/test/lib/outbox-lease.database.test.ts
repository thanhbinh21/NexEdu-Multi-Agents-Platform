import { randomUUID } from 'node:crypto';
import { expect, it } from 'vitest';
import { PrismaService } from '../../src/prisma/prisma.service.js';
import { resolveDevelopmentTarget, verifyDevelopmentTarget } from '../../../../scripts/lib/development-targets.mjs';

it.skipIf(process.env.RUN_DATABASE_TESTS !== 'true')('rejects an expired outbox claim on the owner PostgreSQL database', async () => {
  await verifyDevelopmentTarget(resolveDevelopmentTarget('payment', { env: { ...process.env, NODE_ENV: 'development' } }));
  const db = new PrismaService();
  const rollback = new Error('ROLLBACK_LEASE_FIXTURE');
  try {
    await expect(db.$transaction(async tx => {
      const id = randomUUID();
      const first = new Date(Date.now() - 1000);
      await tx.outboxEvent.create({ data: {
        id, topic: 'engineering.lease-fixture', dedupeKey: id, payload: {},
        status: 'PROCESSING', updatedAt: first,
      } });
      const second = new Date(first.getTime() + 1);
      await tx.outboxEvent.update({ where: { id }, data: { updatedAt: second } });
      const stale = await tx.outboxEvent.updateMany({
        where: { id, status: 'PROCESSING', updatedAt: first },
        data: { status: 'FAILED' },
      });
      expect(stale.count).toBe(0);
      const current = await tx.outboxEvent.update({
        where: { id, status: 'PROCESSING', updatedAt: second },
        data: { status: 'PUBLISHED' },
      });
      expect(current.status).toBe('PUBLISHED');
      await expect(tx.outboxEvent.update({
        where: { id, status: 'PROCESSING', updatedAt: first }, data: { status: 'PENDING' },
      })).rejects.toMatchObject({ code: 'P2025' });
      throw rollback;
    })).rejects.toBe(rollback);
  } finally {
    await db.$disconnect();
  }
}, 30_000);
