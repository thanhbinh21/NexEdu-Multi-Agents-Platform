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
  it('does not recover or run broadcast delivery unless both Platform runtime and the worker are enabled', async () => {
    vi.useFakeTimers();
    vi.stubEnv('PLATFORM_RUNTIME_ENABLED', 'false');
    vi.stubEnv('PLATFORM_NOTIFICATION_BROADCAST_ENABLED', 'false');
    const service = new NotificationBroadcastService(makePrisma());
    const recover = vi.spyOn(service as any, 'recoverStaleClaims');

    await service.onModuleInit();

    expect(recover).not.toHaveBeenCalled();
    await service.onModuleDestroy();
    vi.useRealTimers();
    vi.unstubAllEnvs();
  });

  it('recovers broadcast claims only after both Platform runtime and the worker are enabled', async () => {
    vi.useFakeTimers();
    vi.stubEnv('PLATFORM_RUNTIME_ENABLED', 'true');
    vi.stubEnv('PLATFORM_NOTIFICATION_BROADCAST_ENABLED', 'true');
    const service = new NotificationBroadcastService(makePrisma());
    const recover = vi.spyOn(service as any, 'recoverStaleClaims').mockResolvedValue(undefined);
    const process = vi.spyOn(service, 'processNextBatch').mockResolvedValue(undefined);

    await service.onModuleInit();

    expect(recover).toHaveBeenCalledOnce();
    expect(process).toHaveBeenCalledOnce();
    await service.onModuleDestroy();
    vi.useRealTimers();
    vi.unstubAllEnvs();
  });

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
      where: { id: { in: ['recipient-1'] }, status: 'PROCESSING', claimToken: expect.any(String) },
      data: expect.objectContaining({ status: 'PENDING', lastErrorCode: 'BROADCAST_BATCH_DELIVERY_FAILED' }),
    }));
  });

  it('groups failed recipient recovery without changing attempt-based backoff', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-11-10T03:40:00.000Z'));
    const prisma = makePrisma(true);
    const claimed = [
      { id: 'recipient-1', broadcastId: campaign.id, userId: learnerId, attemptCount: 2 },
      { id: 'recipient-2', broadcastId: campaign.id, userId: 'learner-2', attemptCount: 2 },
      { id: 'recipient-3', broadcastId: campaign.id, userId: 'learner-3', attemptCount: 5 },
    ];
    prisma.notificationBroadcastRecipient.findMany
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce(claimed.map(({ id, broadcastId }) => ({ id, broadcastId })))
      .mockResolvedValueOnce(claimed);
    prisma.$transaction.mockRejectedValueOnce(new Error('delivery failed'));
    const service = new NotificationBroadcastService(prisma);

    await service.processNextBatch();

    const failureUpdates = prisma.notificationBroadcastRecipient.updateMany.mock.calls
      .map(([args]: [any]) => args)
      .filter((args: any) => args.where.status === 'PROCESSING');
    expect(failureUpdates).toHaveLength(2);
    const retryGroup = failureUpdates.find(({ where }: any) => where.id.in.includes('recipient-1'));
    const exhaustedGroup = failureUpdates.find(({ where }: any) => where.id.in.includes('recipient-3'));
    expect(retryGroup?.where).toMatchObject({ id: { in: ['recipient-1', 'recipient-2'] }, status: 'PROCESSING', claimToken: expect.any(String) });
    expect(retryGroup?.data).toMatchObject({ status: 'PENDING', nextAttemptAt: new Date('2026-11-10T03:40:30.000Z') });
    expect(exhaustedGroup?.where).toMatchObject({ id: { in: ['recipient-3'] }, status: 'PROCESSING', claimToken: expect.any(String) });
    expect(exhaustedGroup?.data).toMatchObject({ status: 'FAILED', nextAttemptAt: new Date('2026-11-10T03:44:00.000Z') });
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

  it('waits for the active delivery batch before module shutdown completes', async () => {
    const service = new NotificationBroadcastService(makePrisma(true));
    let resume!: () => void;
    const blocked = new Promise<void>((resolve) => { resume = resolve; });
    vi.spyOn(service as any, 'recoverStaleClaims').mockReturnValue(blocked);

    const batch = service.processNextBatch();
    let shutdownComplete = false;
    const shutdown = Promise.resolve(service.onModuleDestroy()).then(() => { shutdownComplete = true; });
    await Promise.resolve();
    const completedBeforeBatch = shutdownComplete;
    resume();
    await Promise.all([batch, shutdown]);

    expect(completedBeforeBatch).toBe(false);
    expect(shutdownComplete).toBe(true);
  });

  it('stops claiming new broadcasts immediately while allowing its active batch to finish', async () => {
    const service = new NotificationBroadcastService(makePrisma(true));
    let completeBatch!: () => void;
    const active = new Promise<void>((resolve) => { completeBatch = resolve; });
    const recovery = vi.spyOn(service as any, 'recoverStaleClaims').mockReturnValue(active);
    const batch = service.processNextBatch();
    service.stopAcceptingWork();
    await service.processNextBatch();
    expect(recovery).toHaveBeenCalledOnce();
    let finished = false;
    const draining = service.drain().then(() => { finished = true; });
    await Promise.resolve();
    expect(finished).toBe(false);
    completeBatch();
    await Promise.all([batch, draining]);
    expect(finished).toBe(true);
  });

  it.each(['stale', 'pending'])('does not claim a new batch if drain starts during %s discovery', async (stage) => {
    const prisma = makePrisma(true);
    const service = new NotificationBroadcastService(prisma);
    let resume!: (value: any) => void;
    const discovered = new Promise<any>((resolve) => { resume = resolve; });
    if (stage === 'stale') vi.spyOn(service as any, 'recoverStaleClaims').mockReturnValue(discovered);
    else {
      vi.spyOn(service as any, 'recoverStaleClaims').mockResolvedValue(undefined);
      prisma.notificationBroadcastRecipient.findMany.mockReturnValue(discovered);
    }
    const batch = service.processNextBatch();
    if (stage === 'pending') await vi.waitFor(() => expect(prisma.notificationBroadcastRecipient.findMany).toHaveBeenCalled());
    service.stopAcceptingWork();
    resume([{ id: 'new-recipient', broadcastId: campaign.id }]);
    await batch;
    if (stage === 'stale') expect(prisma.notificationBroadcastRecipient.findMany).not.toHaveBeenCalled();
    expect(prisma.notificationBroadcastRecipient.updateMany.mock.calls.filter(([input]: any[]) => input.data.status === 'PROCESSING')).toHaveLength(0);
    expect(prisma.tx.notification.createMany).not.toHaveBeenCalled();
  });
});
