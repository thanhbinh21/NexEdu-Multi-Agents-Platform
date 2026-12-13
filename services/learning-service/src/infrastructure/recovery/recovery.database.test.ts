import { randomUUID } from 'node:crypto';
import { expect, it, vi } from 'vitest';
import { resolveDevelopmentTarget, verifyDevelopmentTarget } from '../../../../../scripts/lib/development-targets.mjs';
import { PrismaService } from '../../prisma/prisma.service.js';
import type { Prisma } from '../../generated/prisma/index.js';
import { DlqController } from './dlq.controller.js';
import { handlePaymentOrderCompletedEvent } from '../messaging/kafka-consumer.js';

vi.mock('@lms/nestjs-common', async (original) => ({
  ...await original<typeof import('@lms/nestjs-common')>(),
  verifyAdminCapability: async () => ({ allowed: true }),
}));

const databaseTest = it.skipIf(process.env.RUN_DATABASE_TESTS !== 'true');

async function withRollback(check: (tx: Prisma.TransactionClient) => Promise<void>) {
  const target = resolveDevelopmentTarget('learning', { env: { ...process.env, NODE_ENV: 'development' } });
  await verifyDevelopmentTarget(target);
  expect(process.env.DATABASE_URL === target.connectionString).toBe(true);
  const db = new PrismaService();
  const rollback = new Error('ROLLBACK_FIXTURE');
  try {
    await expect(db.$transaction(async tx => {
      await check(tx);
      throw rollback;
    }, { timeout: 15000 })).rejects.toBe(rollback);
  } finally {
    await db.$disconnect();
  }
}

// Preserve the outer fixture when a real unique constraint aborts a service transaction.
async function transaction(tx: Prisma.TransactionClient, run: (tx: Prisma.TransactionClient) => Promise<unknown>) {
  await tx.$executeRaw`SAVEPOINT owner_write`;
  try {
    return await run(tx);
  } catch (error) {
    await tx.$executeRaw`ROLLBACK TO SAVEPOINT owner_write`;
    throw error;
  }
}

databaseTest('rolls back DLQ resolution if the audit write is interrupted', () => withRollback(async tx => {
  const { id } = await tx.failedEvent.create({ data: {
    eventId: randomUUID(), topic: 'fixture', payload: {}, retryCount: 3, errorMessage: 'fixture',
  } });
  const failAudit = async () => { throw new Error('audit interrupted'); };
  const client = { failedEvent: tx.failedEvent, supportActionAudit: { create: failAudit } };
  const controller = new DlqController({
    ...client, $transaction: (run: (db: typeof client) => Promise<unknown>) => transaction(tx, () => run(client)),
  } as never);
  const result = await controller.resolveFailedEvent({
    headers: { 'x-user-id': randomUUID() }, params: { id }, method: 'PATCH', body: { status: 'IGNORED' },
  } as never);
  expect(result).toMatchObject({ success: false, code: 500 });
  expect(await tx.failedEvent.findUnique({ where: { id } })).toMatchObject({ status: 'PENDING', retryCount: 3 });
}), 30000);

databaseTest('recovers the secondary order source after a real enrollment P2002', () => withRollback(async tx => {
  const userId = randomUUID(), courseId = randomUUID(), courseVersionId = randomUUID();
  const orderId = randomUUID();
  const event = {
    event_id: randomUUID(), trace_id: randomUUID(),
    data: {
      user_id: userId, course_id: courseId, course_version_id: randomUUID(), order_id: orderId,
      instructor_id: randomUUID(), amount: 100000, currency: 'VND', payment_method: 'sepay' as const,
      payment_reference: 'NEXEDU-ORDER-1', provider_transaction_id: randomUUID(), paid_at: new Date().toISOString(),
    },
  };
  let first = true;
  const service = {
    enrollment: tx.enrollment, enrollmentEntitlementSource: tx.enrollmentEntitlementSource,
    $transaction: async (run: (client: Prisma.TransactionClient) => Promise<unknown>) => {
      if (first) {
        first = false;
        await tx.enrollment.create({ data: { userId, courseId, courseVersionId } });
      }
      return transaction(tx, run);
    },
  } as never;
  for (let i = 0; i < 2; i++) {
    expect(await handlePaymentOrderCompletedEvent(service, event)).toBe('ENROLLMENT_ALREADY_EXISTS');
    const rows = await tx.enrollment.findMany({ where: { userId, courseId }, include: { entitlementSources: true } });
    expect(rows).toMatchObject([{ courseVersionId, orderId: null, entitlementSources: [{
      sourceType: 'LEGACY_ORDER', sourceId: orderId, courseVersionId: event.data.course_version_id,
    }] }]);
  }
}), 30000);
