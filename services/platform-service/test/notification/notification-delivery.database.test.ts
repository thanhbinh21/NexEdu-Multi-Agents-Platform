import { randomUUID } from 'node:crypto';
import { expect, it, vi } from 'vitest';
import { resolveDevelopmentTarget, verifyDevelopmentTarget } from '../../../../scripts/lib/development-targets.mjs';
import { PrismaClient, type Prisma } from '../../src/generated/prisma/index.js';
import { TOPICS } from '@lms/kafka-client';
import { DrainTracker } from '@lms/nestjs-common';
import { EmailDeliveryService } from '../../src/notification/email-delivery.service.js';
import { NotificationEventsService } from '../../src/notification/notification-events.service.js';
import { NotificationBroadcastService } from '../../src/notification/notification-broadcast.service.js';
import { NotificationService } from '../../src/notification/notification.service.js';

vi.mock('../../src/lib/user.js', () => ({ getUserData: async (id: string) => ({ id, name: 'Fixture', email: 'fixture@example.test' }) }));

vi.mock('@lms/nestjs-common', async original => ({
  ...await original<typeof import('@lms/nestjs-common')>(),
  readRuntimeSystemConfig: async () => ({ value: true }),
}));

it('never verifies a simulated transactional email as sent', async () => {
  const target = resolveDevelopmentTarget('platform');
  await verifyDevelopmentTarget(target);
  expect(process.env.DATABASE_URL === target.connectionString).toBe(true);
  const db = new PrismaClient();
  const eventId = randomUUID();
  const topic = TOPICS.PAYMENT_ORDER_COMPLETED;
  const timestamp = new Date().toISOString();
  const rollback = new Error('rollback fixture');
  vi.stubEnv('AUTH_EMAIL_MODE', 'mock');
  vi.stubEnv('DEMO_NOTIFICATION_FAIL_ATTEMPTS', '0');
  try {
    await expect(db.$transaction(async tx => {
      const worker = new NotificationEventsService(tx as never, new EmailDeliveryService(new DrainTracker()));
      await worker.replayDeadLetter(topic, {
        event_id: eventId, event_type: topic, trace_id: randomUUID(), timestamp,
        data: {
          order_id: randomUUID(), user_id: randomUUID(), course_id: randomUUID(), course_version_id: randomUUID(),
          instructor_id: randomUUID(), amount: 100000, currency: 'VND', payment_method: 'sepay',
          payment_reference: 'fixture', provider_transaction_id: randomUUID(), paid_at: timestamp,
        },
      });
      expect(await tx.notification.findUnique({ where: { eventId } })).toMatchObject({
        status: 'MOCKED', sentAt: null, attemptCount: 1,
      });
      expect(await worker.verifyDeadLetter(topic, eventId)).toMatchObject({ verified: false });
      throw rollback;
    })).rejects.toBe(rollback);
  } finally {
    vi.unstubAllEnvs();
    await db.$disconnect();
  }
}, 15000);

it('deduplicates both path recipients without counting email receipts as unread', async () => {
  const target = resolveDevelopmentTarget('platform');
  await verifyDevelopmentTarget(target);
  expect(process.env.DATABASE_URL === target.connectionString).toBe(true);
  const db = new PrismaClient();
  const rollback = new Error('rollback fixture');
  const topic = TOPICS.PATH_ENROLLED;
  const event = {
    event_id: randomUUID(), event_type: topic, trace_id: randomUUID(), timestamp: new Date().toISOString(),
    data: { user_id: randomUUID(), creator_id: randomUUID(), creator_path_id: randomUUID(), path_title: 'HTTP', path_revision: 1 },
  };
  vi.stubEnv('AUTH_EMAIL_MODE', 'mock');
  vi.stubEnv('DEMO_NOTIFICATION_FAIL_ATTEMPTS', '0');
  try {
    await expect(db.$transaction(async tx => {
      const worker = new NotificationEventsService(tx as never, new EmailDeliveryService(new DrainTracker()));
      const feed = new NotificationService(tx as never);
      await worker.replayDeadLetter(topic, event);
      await worker.replayDeadLetter(topic, event);
      for (const userId of [event.data.user_id, event.data.creator_id]) {
        const rows = await tx.notification.findMany({ where: { userId } });
        expect(rows).toHaveLength(2);
        expect(rows.find(row => row.channel === 'EMAIL')).toMatchObject({ status: 'MOCKED', sentAt: null, attemptCount: 1 });
        expect(await feed.listMine(userId, true, 10)).toMatchObject({
          unreadCount: 1, items: [{ channel: 'IN_APP', status: 'SENT' }],
        });
      }
      expect((await worker.verifyDeadLetter(topic, event.event_id)).verified).toBe(false);
      throw rollback;
    }, { timeout: 15000 })).rejects.toBe(rollback);
    expect(await db.notification.count({ where: { eventId: { startsWith: event.event_id } } })).toBe(0);
  } finally {
    vi.unstubAllEnvs();
    await db.$disconnect();
  }
}, 30000);

it('locks both channel keys together and rolls back BOTH before dispatch', async () => {
  const target = resolveDevelopmentTarget('platform');
  await verifyDevelopmentTarget(target);
  expect(process.env.DATABASE_URL === target.connectionString).toBe(true);
  const db = new PrismaClient();
  const commandId = randomUUID();
  const key = `admin-direct:${commandId}`;
  const where = { eventId: { in: [key, `${key}:email`] } };
  const mail = vi.fn();
  const rollback = new Error('rollback fixture');
  const service = new NotificationService({
    $transaction: (run: (tx: Prisma.TransactionClient) => Promise<unknown>) =>
      db.$transaction(async (tx) => {
        await run(tx);
        expect(await tx.notification.count({ where })).toBe(2);
        const [other] = await db.$queryRaw<{ acquired: boolean }[]>`
          SELECT pg_try_advisory_xact_lock(hashtextextended(${key}, 0)) AS acquired`;
        expect(other.acquired).toBe(false);
        throw rollback;
      }),
  } as any);
  try {
    await expect(service.sendDirectAdminNotification({
      commandId, recipientUserId: randomUUID(), title: 'Test', body: 'Fixture', channel: 'BOTH',
    }, randomUUID(), randomUUID(), mail)).rejects.toBe(rollback);
    expect(await db.notification.count({ where })).toBe(0);
    expect(mail).not.toHaveBeenCalled();
  } finally {
    await db.$disconnect();
  }
}, 15000);

it('fences broadcast dispatch against existing recipient receipts and uncertain attempts', async () => {
  const target = resolveDevelopmentTarget('platform');
  await verifyDevelopmentTarget(target);
  expect(process.env.DATABASE_URL === target.connectionString).toBe(true);
  const db = new PrismaClient();
  const token = randomUUID();
  const rollback = new Error('rollback fixture');
  const send = vi.fn().mockResolvedValue({ deliveryMode: 'DEV_SINK', simulated: true, sinkRecordedAt: new Date().toISOString() });
  try {
    await expect(db.$transaction(async tx => {
      const users = [randomUUID(), randomUUID(), randomUUID()];
      const campaign = await tx.notificationBroadcast.create({
        data: {
          commandId: randomUUID(), audience: 'LEARNERS', channel: 'EMAIL', title: 'Fixture', body: 'Test',
          createdBy: randomUUID(), recipientCount: users.length,
          recipients: { create: users.map(userId => ({
            userId, channel: 'EMAIL', status: 'PROCESSING', claimToken: token, claimedAt: new Date(), lastErrorCode: 'BROADCAST_CLAIMED',
          })) },
        },
        include: { recipients: true },
      });
      await tx.notification.createMany({ data: users.slice(0, 2).map((userId, index) => ({
        userId, eventId: `admin-broadcast-email:${campaign.id}:${userId}`, title: 'Fixture', body: 'Test',
        type: 'ADMIN_BROADCAST', channel: 'EMAIL', status: index ? 'FAILED' : 'SENT',
        lastError: index ? 'EMAIL_DELIVERY_UNCERTAIN' : null, sentAt: index ? null : new Date(),
        metadata: index ? {} : { deliveryMode: 'RESEND', messageId: 'fixture-receipt' },
      })) });
      const service = new NotificationBroadcastService(tx as never, { sendAdminNotificationEmail: send } as never);
      vi.spyOn(service as any, 'fetchRecipientContacts').mockResolvedValue({
        ok: true, contacts: new Map(users.map(user => [user, { email: 'fixture@example.test' }])),
      });
      await service['deliverEmailBatch'](campaign, campaign.recipients, token);
      expect(send).toHaveBeenCalledOnce();
      expect(send.mock.calls[0][3]).toBe(`admin-broadcast-email:${campaign.id}:${users[2]}`);
      const rows = await tx.notificationBroadcastRecipient.findMany({ where: { broadcastId: campaign.id } });
      expect(users.map(user => rows.find(row => row.userId === user)?.status)).toEqual(['SENT', 'FAILED', 'SENT']);
      throw rollback;
    }, { timeout: 15000 })).rejects.toBe(rollback);
  } finally {
    await db.$disconnect();
  }
}, 30000);
