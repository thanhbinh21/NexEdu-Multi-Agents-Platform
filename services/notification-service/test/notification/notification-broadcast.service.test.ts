import { afterEach, describe, expect, it, vi } from 'vitest';
import { NotificationBroadcastService } from '../../src/notification/notification-broadcast.service.js';

const adminId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const learnerId = 'nexedu-learner-runtime';
const command = {
  commandId: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
  audience: 'LEARNERS' as const,
  title: 'Lịch bảo trì',
  body: 'Nền tảng sẽ bảo trì vào cuối tuần.',
};
const campaign = {
  id: command.commandId,
  commandId: command.commandId,
  audience: command.audience,
  title: command.title,
  body: command.body,
  status: 'QUEUED',
  recipientCount: 1,
  createdBy: adminId,
  traceId: 'trace-broadcast',
  createdAt: new Date('2026-11-05T10:00:00.000Z'),
  completedAt: null,
};

function makePrisma(seedCampaign = false) {
  let storedCampaign: typeof campaign | null = seedCampaign ? campaign : null;
  const tx = {
    notificationBroadcast: { create: vi.fn(async () => { storedCampaign = campaign; return campaign; }) },
    notificationBroadcastRecipient: { createMany: vi.fn().mockResolvedValue({ count: 1 }), updateMany: vi.fn().mockResolvedValue({ count: 1 }) },
    notification: { createMany: vi.fn().mockResolvedValue({ count: 1 }) },
  };
  const prisma: any = {
    $transaction: vi.fn(async (fn: (client: any) => unknown) => fn(tx)),
    notificationBroadcast: {
      findUnique: vi.fn(async ({ where }: any) => where.commandId || where.id ? storedCampaign : null),
      findMany: vi.fn().mockResolvedValue([campaign]),
      count: vi.fn().mockResolvedValue(1),
      update: vi.fn().mockResolvedValue(campaign),
    },
    notificationBroadcastRecipient: {
      findMany: vi.fn().mockResolvedValue([]),
      updateMany: vi.fn().mockResolvedValue({ count: 1 }),
      groupBy: vi.fn().mockResolvedValue([{ broadcastId: campaign.id, status: 'PENDING', _count: { _all: 1 } }]),
    },
    notification: { createMany: vi.fn() },
    tx,
  };
  return prisma;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('NotificationBroadcastService', () => {
  it('snapshots Auth recipients and returns an exact retry without creating a second broadcast', async () => {
    const prisma = makePrisma();
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({
      success: true, code: 200, message: 'OK', data: { userIds: [learnerId, learnerId] }, trace_id: 'trace-broadcast',
    }), { status: 200, headers: { 'content-type': 'application/json' } }));
    vi.stubGlobal('fetch', fetchMock);
    const service = new NotificationBroadcastService(prisma);

    const first = await service.create(command, adminId, 'trace-broadcast');
    const replay = await service.create(command, adminId, 'trace-broadcast');

    expect(first.recipientCount).toBe(1);
    expect(replay.id).toBe(first.id);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(prisma.tx.notificationBroadcast.create).toHaveBeenCalledTimes(1);
    expect(prisma.tx.notificationBroadcastRecipient.createMany).toHaveBeenCalledWith({
      data: [{ broadcastId: command.commandId, userId: learnerId }], skipDuplicates: true,
    });
  });

  it('writes each notification with a deterministic event ID and marks the claimed recipient sent atomically', async () => {
    const prisma = makePrisma(true);
    prisma.notificationBroadcastRecipient.findMany
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([{ id: 'recipient-1', broadcastId: campaign.id }])
      .mockResolvedValueOnce([{ id: 'recipient-1', broadcastId: campaign.id, userId: learnerId, attemptCount: 1 }]);
    prisma.notificationBroadcastRecipient.groupBy.mockResolvedValue([{ status: 'SENT', _count: { _all: 1 } }]);
    const service = new NotificationBroadcastService(prisma);

    await service.processNextBatch();

    expect(prisma.tx.notification.createMany).toHaveBeenCalledWith(expect.objectContaining({
      skipDuplicates: true,
      data: [expect.objectContaining({
        userId: learnerId,
        type: 'ADMIN_BROADCAST',
        eventId: `admin-broadcast:${campaign.id}:${learnerId}`,
      })],
    }));
    expect(prisma.tx.notificationBroadcastRecipient.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ status: 'PROCESSING' }),
      data: expect.objectContaining({ status: 'SENT' }),
    }));
    expect(prisma.notificationBroadcast.update).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ status: 'COMPLETED' }),
    }));
  });

  it('records a safe error code and leaves failed delivery pending for bounded retry', async () => {
    const prisma = makePrisma(true);
    prisma.notificationBroadcastRecipient.findMany
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([{ id: 'recipient-1', broadcastId: campaign.id }])
      .mockResolvedValueOnce([{ id: 'recipient-1', broadcastId: campaign.id, userId: learnerId, attemptCount: 1 }]);
    prisma.$transaction.mockRejectedValueOnce(new Error('provider details must not be surfaced'));
    const service = new NotificationBroadcastService(prisma);

    await service.processNextBatch();

    expect(prisma.notificationBroadcastRecipient.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: 'recipient-1', status: 'PROCESSING', claimToken: expect.any(String) },
      data: expect.objectContaining({ status: 'PENDING', lastErrorCode: 'BROADCAST_BATCH_DELIVERY_FAILED' }),
    }));
  });

  it('recovers a stale claim on a later worker cycle and resumes delivery after a restart', async () => {
    const prisma = makePrisma(true);
    prisma.notificationBroadcastRecipient.findMany.mockImplementation(async ({ where }: any) => {
      if (where.status === 'PROCESSING' && where.claimedAt) {
        return [{ id: 'recipient-1', broadcastId: campaign.id }];
      }
      if (where.status === 'PENDING') return [{ id: 'recipient-1', broadcastId: campaign.id }];
      if (where.claimToken) {
        return [{ id: 'recipient-1', broadcastId: campaign.id, userId: learnerId, attemptCount: 2 }];
      }
      return [];
    });
    prisma.notificationBroadcastRecipient.groupBy.mockResolvedValue([{ status: 'SENT', _count: { _all: 1 } }]);
    const service = new NotificationBroadcastService(prisma);

    await service.processNextBatch();

    expect(prisma.notificationBroadcastRecipient.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ status: 'PROCESSING', claimedAt: expect.objectContaining({ lt: expect.any(Date) }) }),
      data: expect.objectContaining({ status: 'PENDING', lastErrorCode: 'BROADCAST_CLAIM_RECOVERED' }),
    }));
    expect(prisma.tx.notification.createMany).toHaveBeenCalledWith(expect.objectContaining({
      data: [expect.objectContaining({
        userId: learnerId,
        eventId: `admin-broadcast:${campaign.id}:${learnerId}`,
      })],
      skipDuplicates: true,
    }));
  });

  it('reconciles a repeated retry after another request already requeued the failed recipients', async () => {
    const prisma = makePrisma(true);
    prisma.notificationBroadcastRecipient.updateMany.mockResolvedValueOnce({ count: 0 });
    prisma.notificationBroadcastRecipient.groupBy.mockResolvedValueOnce([
      { broadcastId: campaign.id, status: 'PENDING', _count: { _all: 1 } },
    ]);
    const service = new NotificationBroadcastService(prisma);

    const result = await service.retry(campaign.id);

    expect(result.status).toBe('QUEUED');
    expect(result.pendingCount).toBe(1);
    expect(prisma.notificationBroadcast.update).not.toHaveBeenCalled();
  });
});
